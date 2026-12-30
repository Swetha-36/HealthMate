import { WorkspaceVoice } from '../../components/medmini/VoiceTools';
import React, { useEffect, useState, useRef } from 'react';
import {
  Alert,
  AppState,
  Image,
  Modal,
  Platform,
  ScrollView,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Ambulance,
  Droplets,
  HeartHandshake,
  PhoneCall,
  Pill,
  ScanLine,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import QRCode from 'react-native-qrcode-svg';
import { useAppTheme } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { getAuthToken } from '../../services/apiClient';
import { acquireLifelinePushToken, getLifelineInstallationId } from './notifications';
import {
  ActionCard,
  Badge,
  Btn,
  Choice,
  Field,
  KpiStrip,
  Page,
  Photo,
  Scanner,
  StepBar,
  TwoCol,
  dateText,
  gps,
  timeAgo,
  useJob,
  useLayout,
  useStyles,
} from './ui';
import {
  computeDeskMetrics,
  defaultCooldownDate,
  formatDistance,
  getDonorRestStatus,
  isValidDistance,
} from './helpers';
import { life, nonce, remote } from './service';

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
const PRODUCTS = ['PRBC', 'SDP', 'Whole blood', 'FFP'];

function caseTone(state) {
  if (state === 'VERIFIED') return 'primary';
  if (state === 'FULFILLED') return 'success';
  if (state === 'PENDING') return 'warning';
  if (state === 'REJECTED' || state === 'EXPIRED') return 'danger';
  return 'neutral';
}

function caseLabel(state) {
  if (state === 'PENDING') return 'Awaiting review';
  if (state === 'VERIFIED') return 'Active SOS';
  if (state === 'FULFILLED') return 'Fulfilled';
  if (state === 'EXPIRED') return 'Expired';
  if (state === 'REJECTED') return 'Rejected';
  if (state === 'CLOSED') return 'Closed';
  return state || 'Unknown';
}

export function Entry({ navigation, guest = false }) {
  return (
    <Btn
      red
      icon={Ambulance}
      title={guest ? 'Emergency transport' : 'Emergency Lifeline'}
      onPress={() => navigation.navigate(guest ? 'LifeTransport' : 'Lifeline')}
    />
  );
}

export function Hub({ navigation }) {
  const s = useStyles();
  const { COLORS: C } = useAppTheme();
  const { isWide, isNarrow, isLargeText } = useLayout();
  const job = useJob('board');
  const [qrToken, setQrToken] = useState(null);
  const b = job.data;
  const acceptedAlert = b?.alerts?.find((a) => a.state === 'ACCEPTED' && a.token);
  const go = (name) => navigation.navigate(name);
  const hasSavedCoords =
    b?.donor?.lat !== null &&
    b?.donor?.lat !== undefined &&
    b?.donor?.lon !== null &&
    b?.donor?.lon !== undefined;
  const radarItems = Array.isArray(b?.radar) ? b.radar : [];
  const hasRadarDistance = radarItems.some((item) => isValidDistance(item.distance));
  const donorTone = b?.donor?.deferred
    ? 'warning'
    : b?.donor?.available
      ? 'success'
      : 'neutral';
  const donorStatusLabel = b?.donor?.deferred
    ? 'Deferred'
    : b?.donor?.available
      ? 'Active'
      : 'Paused';
  const myCases = Array.isArray(b?.cases) ? b.cases.filter((c) => !c.external) : [];
  const useGrid = !isNarrow && !isLargeText;

  const toggleAvailability = (nextVal) => {
    if (!nextVal && b?.donor?.available) {
      job.run(() =>
        life('donor', {
          group: b.donor.group,
          lat: b.donor.lat,
          lon: b.donor.lon,
          available: false,
        }),
      );
    } else if (nextVal) {
      go('LifeDonor');
    }
  };

  const mainColumn = (
    <View style={s.stack}>
      <View style={s.grid2x2}>
        <View style={useGrid ? s.gridHalf : s.gridFull}>
          <ActionCard
            icon={Droplets}
            tone="danger"
            title="Blood / SDP"
            body="Submit a hospital requisition slip for bank review and coordinated donor alerts."
            cta="Request blood"
            onPress={() => go('BloodRequest')}
          />
        </View>
        <View style={useGrid ? s.gridHalf : s.gridFull}>
          <ActionCard
            icon={Pill}
            tone="primary"
            title="ICU pharmacy"
            body="Check verified local stock freshness and place a 10-minute hold."
            cta="Search stock"
            onPress={() => go('LifeStock')}
          />
        </View>
        <View style={useGrid ? s.gridHalf : s.gridFull}>
          <ActionCard
            icon={Ambulance}
            tone="danger"
            title="Ambulance dispatch"
            body="Request BLS, ALS, ICU, or NICU/PICU transport with live status tracking."
            cta="Dispatch fleet"
            onPress={() => go('LifeTransport')}
          />
        </View>
        <View style={useGrid ? s.gridHalf : s.gridFull}>
          <ActionCard
            icon={ShieldCheck}
            tone="navy"
            title="Medical ID"
            body="Control responder-visible blood group, allergies, medicines, and QR rotation."
            cta="Manage ID"
            onPress={() => go('EmergencyCard')}
          />
        </View>
      </View>

      <View style={s.panel}>
        <View style={s.rowBetween}>
          <Text style={s.title}>My requests</Text>
          {job.lastUpdated ? (
            <Text style={s.subtle}>Updated {timeAgo(job.lastUpdated)}</Text>
          ) : null}
        </View>
        {job.loading ? (
          <Text style={s.muted}>Loading requests…</Text>
        ) : job.error && !b ? (
          <Text style={s.muted}>Requests unavailable until refresh succeeds.</Text>
        ) : !myCases.length ? (
          <Text style={s.muted}>Your blood requests and review updates will appear here.</Text>
        ) : (
          <View style={s.stack}>
            {myCases.map((c) => (
              <View key={c.id} style={s.panelMuted}>
                <View style={s.rowBetween}>
                  <Text style={s.textStrong}>
                    {c.group} · {c.product} · {c.filled}/{c.units} confirmed
                  </Text>
                  <Badge label={caseLabel(c.state)} tone={caseTone(c.state)} />
                </View>
                <Text style={s.muted}>
                  {c.bank}
                  {c.critical ? ' · CRITICAL' : ''}
                  {c.expires ? ` · Until ${dateText(c.expires)}` : ''}
                </Text>
                <Btn
                  light
                  compact
                  title="Open tracker"
                  onPress={() => navigation.navigate('BloodTracker', { caseId: c.id })}
                />
              </View>
            ))}
          </View>
        )}
      </View>

      {(b?.desk || b?.pharmacy) && (
        <View style={s.panel}>
          <Text style={s.over}>AUTHORIZED STAFF PORTALS</Text>
          <View style={s.row}>
            {b?.desk ? (
              <Btn navy title="Hospital blood desk" stretch onPress={() => go('BloodDesk')} />
            ) : null}
            {b?.pharmacy ? (
              <Btn title="Pharmacy stock portal" stretch onPress={() => go('StockPortal')} />
            ) : null}
          </View>
        </View>
      )}
    </View>
  );

  const sideColumn = (
    <View style={s.stack}>
      <View style={s.panel}>
        <View style={s.rowBetween}>
          <Text style={s.over}>VOLUNTEER NETWORK</Text>
          <Badge label={donorStatusLabel} tone={donorTone} />
        </View>
        <View style={s.rowBetween}>
          <View style={s.grow}>
            <Text style={s.title}>
              {b?.donor?.group ? `Blood group ${b.donor.group}` : 'Donor profile not set'}
            </Text>
            <Text style={s.muted}>
              Last recorded donation: {b?.donor?.last || 'Not recorded'}
            </Text>
            {b?.donor?.deferred && b?.donor?.until ? (
              <Text style={s.warnAmber}>Bank review date: {dateText(b.donor.until)}</Text>
            ) : null}
          </View>
          {b?.donor?.group ? <Badge label={b.donor.group} tone="danger" /> : null}
        </View>
        <View style={s.divider} />
        <View style={s.rowNoWrap}>
          <View style={s.grow}>
            <Text style={s.textStrong}>Available for SOS pings</Text>
            <Text style={s.subtle}>
              {b?.donor?.available && hasSavedCoords
                ? 'Using your saved location · 24h opt-in'
                : 'Opt in for 24h · Bank confirms suitability at arrival'}
            </Text>
          </View>
          <Switch
            accessibilityLabel="Available for SOS pings"
            value={Boolean(b?.donor?.available)}
            disabled={job.busy || Boolean(b?.donor?.deferred)}
            trackColor={{ false: C.switchInactiveTrack, true: C.secondary }}
            thumbColor={b?.donor?.available ? C.primary : C.surface}
            onValueChange={toggleAvailability}
          />
        </View>
        <Btn
          light
          icon={HeartHandshake}
          title={b?.donor ? 'Update donor profile' : 'Set up donor profile'}
          onPress={() => go('LifeDonor')}
        />
        {acceptedAlert ? (
          <Btn
            icon={ScanLine}
            title="View Check-In QR"
            onPress={() => setQrToken(acceptedAlert.token)}
          />
        ) : null}
        {b?.alerts?.map((a) => (
          <Offer key={a.id} a={a} job={job} />
        ))}
      </View>

      <View style={s.panel}>
        <View style={s.rowBetween}>
          <Text style={s.over}>
            {hasRadarDistance ? 'ACTIVE REQUESTS NEARBY' : 'ACTIVE REQUESTS'}
          </Text>
          <Badge
            label={job.loading ? 'Loading' : radarItems.length ? `${radarItems.length} open` : 'None'}
            tone={radarItems.length ? 'danger' : 'neutral'}
          />
        </View>
        {job.loading ? (
          <Text style={s.muted}>Checking verified requests…</Text>
        ) : job.error && !b ? (
          <Text style={s.muted}>Active request list unavailable right now.</Text>
        ) : !radarItems.length ? (
          <Text style={s.muted}>No active hospital-verified requests at this moment.</Text>
        ) : (
          <View style={s.stack}>
            {radarItems.map((item) => {
              const distLabel = formatDistance(item.distance);
              return (
                <View key={item.id} style={s.panelMuted}>
                  <View style={s.rowBetween}>
                    <Text style={s.textStrong}>
                      {item.group} · {item.product}
                    </Text>
                    <Badge
                      label={item.critical ? 'Critical' : 'Verified'}
                      tone={item.critical ? 'danger' : 'primary'}
                    />
                  </View>
                  <Text style={s.text}>
                    {item.remaining} unit{item.remaining === 1 ? '' : 's'} needed
                    {distLabel ? ` · ${distLabel}` : ''}
                  </Text>
                  <Text style={s.muted}>{item.bank}</Text>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );

  return (
    <Page title="Emergency Lifeline" navigation={navigation} job={job}>
      <View style={s.hero}>
        <View style={isWide ? s.heroBodyRow : s.stack}>
          <View style={[s.grow, s.stack]}>
            <Text style={s.heroKicker}>HYPER-LOCAL EMERGENCY COORDINATION</Text>
            <Text style={s.heroText}>Get help nearby</Text>
            <Text style={s.heroSub}>
              For immediate danger, call 112. A submitted request does not guarantee a crew.
            </Text>
            <View style={s.row}>
              <Badge label="Hospital-verified blood" tone="dark" icon={ShieldCheck} />
              {b?.masked ? (
                <Badge label="Masked calling active" tone="dark" icon={PhoneCall} />
              ) : null}
            </View>
            <View style={s.row}>
              <Btn
                red
                icon={Ambulance}
                title="Request ambulance"
                onPress={() => go('LifeTransport')}
              />
              <Btn
                light
                title="My existing SOS & tracking"
                onPress={() => go('EmergencySos')}
              />
            </View>
          </View>
          {isWide && !isLargeText ? (
            <View
              style={s.heroArtWrap}
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              <Svg viewBox="0 0 148 112" width={148} height={112}>
                <Circle
                  cx="74"
                  cy="56"
                  r="50"
                  stroke={C.tealOnDark}
                  strokeWidth="1.2"
                  strokeOpacity="0.28"
                  fill="none"
                />
                <Circle
                  cx="74"
                  cy="56"
                  r="34"
                  stroke={C.tealProgress}
                  strokeWidth="1.5"
                  strokeOpacity="0.45"
                  fill="none"
                />
                <Circle
                  cx="74"
                  cy="56"
                  r="18"
                  stroke={C.tealProgress}
                  strokeWidth="2"
                  fill="none"
                />
                <Circle cx="74" cy="56" r="6" fill={C.tealProgress} />
              </Svg>
            </View>
          ) : null}
        </View>
      </View>

      <TwoCol left={mainColumn} right={sideColumn} ratio={1.25} />

      <Modal visible={Boolean(qrToken)} transparent onRequestClose={() => setQrToken(null)}>
        <View style={s.shade}>
          <View style={s.sheet}>
            <View style={s.rowBetween}>
              <View style={s.grow}>
                <Text style={s.over}>BLOOD DESK CHECK-IN</Text>
                <Text style={s.title}>Show this QR at arrival</Text>
              </View>
              <Btn compact neutral icon={X} title="Close" onPress={() => setQrToken(null)} />
            </View>
            {qrToken ? (
              <View style={s.center}>
                <View style={s.qrFrame}>
                  <QRCode
                    size={172}
                    quietZone={12}
                    color={C.qrInk}
                    backgroundColor={C.qrPaper}
                    value={qrToken}
                  />
                </View>
                <Text selectable style={s.muted}>
                  {qrToken}
                </Text>
              </View>
            ) : null}
            <Btn title="Done" onPress={() => setQrToken(null)} />
          </View>
        </View>
      </Modal>
    </Page>
  );
}

export function RequestForm({ navigation, direct = false, done, job }) {
  const s = useStyles();
  const b = job.data;
  const [bank, select] = useState('');
  const [group, setGroup] = useState('');
  const [product, setProduct] = useState('PRBC');
  const [units, setUnits] = useState('1');
  const [ward, setWard] = useState('');
  const [critical, setUrgency] = useState('Standard');
  const [proof, setProof] = useState(null);
  const [member, setMember] = useState('self');
  const [key] = useState(nonce);
  const facility = direct ? b?.desk : bank;
  const parsedUnits = Number(units);
  const unitsValid = Number.isInteger(parsedUnits) && parsedUnits >= 1 && parsedUnits <= 100;
  const hasBanks = b && Object.keys(b.banks || {}).length > 0;

  const submit = () =>
    job.run(async () => {
      const r = await life('cases', {
        bank: facility,
        group,
        product,
        units: parsedUnits,
        ward,
        critical: critical === 'Critical',
        proof,
        direct,
        member: member === 'self' ? null : member,
        nonce: key,
      });
      if (done) done();
      else navigation.replace('BloodTracker', { caseId: r.id });
    });

  const cancelDraft = () => {
    if (done) done();
    else if (navigation?.canGoBack?.()) navigation.goBack();
  };

  const detailsCol = (
    <View style={s.panel}>
      <Text style={s.over}>{direct ? 'AUTHORIZED HOSPITAL ISSUE' : '1 / PATIENT & BANK'}</Text>
      {!direct ? (
        <>
          <Text style={s.headingSm}>Requesting for</Text>
          <Choice values={{ self: 'Myself', ...b?.family }} value={member} set={setMember} />
          <Text style={s.headingSm}>Verified blood bank</Text>
          <Choice values={b?.banks || {}} value={bank} set={select} />
          {b && !hasBanks ? (
            <Text style={s.warn}>
              No verified blood banks available. Contact the hospital directly.
            </Text>
          ) : null}
        </>
      ) : (
        <Text style={s.muted}>Issuing directly for facility: {b?.banks?.[facility] || facility}</Text>
      )}
      <Text style={s.headingSm}>Component</Text>
      <Choice values={PRODUCTS} value={product} set={setProduct} />
      <Text style={s.headingSm}>Blood group</Text>
      <Choice values={GROUPS} value={group} set={setGroup} grid />
      <View style={s.stackSm}>
        <Text style={s.muted}>Units required (1–100)</Text>
        <View style={s.row}>
          <Btn
            light
            title="−"
            accessibilityLabel="Decrease units"
            disabled={parsedUnits <= 1}
            onPress={() => setUnits(String(Math.max(1, parsedUnits - 1)))}
          />
          <Text accessibilityLabel={`Units required: ${units}`} style={s.number}>
            {units}
          </Text>
          <Btn
            light
            title="+"
            accessibilityLabel="Increase units"
            disabled={parsedUnits >= 100}
            onPress={() => setUnits(String(Math.min(100, parsedUnits + 1)))}
          />
        </View>
      </View>
      <Field
        label={direct ? 'Ward or bed (required)' : 'Ward or bed (optional)'}
        value={ward}
        set={setWard}
        placeholder="e.g., Ward 3B, Bed 12"
      />
      <Text style={s.headingSm}>Urgency</Text>
      <Choice values={['Standard', 'Critical']} value={critical} set={setUrgency} />
    </View>
  );

  const proofCol = (
    <View style={s.panel}>
      {!direct ? (
        <>
          <View style={s.rowBetween}>
            <Text style={s.over}>2 / HOSPITAL REQUISITION</Text>
            <Badge
              label={proof ? 'Attached locally' : 'Required'}
              tone={proof ? 'primary' : 'warning'}
            />
          </View>
          <Text style={s.muted}>
            Attach a clear JPEG or PNG under 2 MB. It stays awaiting bank review after submission
            until the blood desk verifies it.
          </Text>
          <Photo image={proof} set={setProof} />
          <View style={s.panelMint}>
            <Text style={s.textStrong}>Privacy protection</Text>
            <Text style={s.muted}>
              Donor phone numbers and exact addresses stay private. Alerts are sent only after
              hospital verification.
            </Text>
          </View>
        </>
      ) : (
        <View style={s.panelMuted}>
          <Text style={s.textStrong}>Direct verification</Text>
          <Text style={s.muted}>
            Staff-issued requests enter Active SOS immediately for the assigned blood bank.
          </Text>
        </View>
      )}
      <Btn
        disabled={
          job.busy ||
          !facility ||
          !group ||
          !unitsValid ||
          (direct ? !ward.trim() : !proof)
        }
        red
        title={direct ? 'Issue verified request' : 'Submit for hospital review'}
        onPress={submit}
      />
      {!direct ? <Btn light title="Cancel" onPress={cancelDraft} /> : null}
    </View>
  );

  if (direct) {
    return (
      <View style={s.stack}>
        {detailsCol}
        {proofCol}
      </View>
    );
  }
  return <TwoCol left={detailsCol} right={proofCol} ratio={1.15} />;
}

export function RequestScreen({ navigation }) {
  const job = useJob('board');
  return (
    <Page title="Request blood" navigation={navigation} job={job}>
      <RequestForm job={job} navigation={navigation} />
    </Page>
  );
}

function Proof({ id, job }) {
  const [img, set] = useState(null);
  const s = useStyles();
  return (
    <>
      <Btn
        light
        title="View requisition"
        onPress={() => job.run(async () => set((await life(`cases/${id}/proof`)).image))}
      />
      <Modal visible={Boolean(img)} animationType="fade" onRequestClose={() => set(null)}>
        <SafeAreaView style={s.safeRoot} edges={['top']}>
          <View style={s.top}>
            <View style={s.topInner}>
              <Text style={[s.title, s.grow]}>Requisition document</Text>
              <Btn compact neutral icon={X} title="Close" onPress={() => set(null)} />
            </View>
          </View>
          <View style={s.root}>
            {img ? (
              <Image
                accessibilityLabel="Submitted requisition slip"
                resizeMode="contain"
                style={s.grow}
                source={{
                  uri: `data:image/${img.startsWith('iVB') ? 'png' : 'jpeg'};base64,${img}`,
                }}
              />
            ) : null}
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}

export function Tracker({ navigation, route }) {
  const job = useJob('board');
  const c = job.data?.cases?.find((v) => v.id === route.params?.caseId);
  const s = useStyles();
  const { COLORS: C } = useAppTheme();

  const statusLeft = c ? (
    <View style={s.panel}>
      <Text style={s.over}>DOCUMENT & COORDINATION</Text>
      <Text style={s.muted}>
        Invited and participating are donor counts, not confirmed blood units.
      </Text>
      {c.offers?.length > 0 ? (
        <View style={s.stack}>
          <Text style={s.headingSm}>Inter-bank reservations</Text>
          {c.offers.map((o) => (
            <View key={o.bank} style={s.panelMuted}>
              <Text style={s.textStrong}>
                {o.name} · {o.units} unit{o.units === 1 ? '' : 's'} reserved
              </Text>
              <Text style={s.muted}>Until {dateText(o.expires)}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={s.muted}>No active inter-bank reservations yet.</Text>
      )}
      {c.reason ? (
        <View style={s.panelDanger}>
          <Text style={s.warn}>Desk note: {c.reason}</Text>
        </View>
      ) : null}
      <Text style={s.subtle}>
        {c.expires
          ? `Verified until ${dateText(c.expires)}`
          : c.state === 'VERIFIED'
            ? 'Active verified request (no expiry timestamp in training mode)'
            : 'Awaiting hospital review'}
      </Text>
      <View style={s.row}>
        {c.proof ? <Proof id={c.id} job={job} /> : null}
        <Btn title="Refresh status" light onPress={job.refresh} />
      </View>
    </View>
  ) : null;

  const radarRight = c ? (
    c.state === 'VERIFIED' ? (
      <View style={s.panel}>
        <Text style={s.over}>ACTIVE SEARCH / {c.ring} KM</Text>
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={s.center}
        >
          <Svg viewBox="0 0 280 220" width="100%" height={220}>
            {[20, 15, 10, 5].map((k) => (
              <React.Fragment key={k}>
                <Circle
                  cx="140"
                  cy="110"
                  r={k * 5}
                  stroke={k <= c.ring ? C.primary : C.border}
                  fill={k === c.ring ? C.primarySoft : 'none'}
                  strokeWidth="2"
                />
                <SvgText
                  x="140"
                  y={123 - k * 5}
                  fontSize="11"
                  textAnchor="middle"
                  fill={C.textPrimary}
                >
                  {k} km
                </SvgText>
              </React.Fragment>
            ))}
            <Circle cx="140" cy="110" r="6" fill={C.danger} />
          </Svg>
        </View>
        <Text style={s.textStrong}>
          Search ring at {c.ring} km around {c.bank}
        </Text>
        <Text style={s.muted}>Hospital-centred search · Donor positions stay private.</Text>
        <View style={s.divider} />
        <Text style={s.headingSm}>Participating donors (anonymized)</Text>
        {c.donors?.length > 0 ? (
          <View style={s.stack}>
            {c.donors.map((dn) => {
              const distLabel = formatDistance(dn.distance);
              return (
                <View key={dn.alias} style={s.panelMuted}>
                  <View style={s.rowBetween}>
                    <Text style={s.textStrong}>{dn.alias}</Text>
                    <Badge
                      label={dn.state}
                      tone={dn.state === 'CHECKED_IN' ? 'success' : 'primary'}
                    />
                  </View>
                  <Text style={s.muted}>
                    {distLabel ? `${distLabel} from hospital` : 'Distance unavailable'}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={s.muted}>No donors have accepted this request yet.</Text>
        )}
        {c.accepted > 0 ? (
          job.data?.masked ? (
            <View style={s.stackSm}>
              <Btn
                icon={PhoneCall}
                title="Request masked call"
                onPress={() =>
                  job.run(async () => {
                    await life(`bridge/requester/${c.id}`, {});
                    Alert.alert('Call requested', 'A masked call request does not confirm connection.');
                  })
                }
              />
              <Text style={s.subtle}>
                Case-level masked bridge only; cannot target an individual donor alias.
              </Text>
            </View>
          ) : (
            <Text style={s.muted}>Masked calling unavailable.</Text>
          )
        ) : null}
      </View>
    ) : (
      <View style={s.panel}>
        <Text style={s.over}>SEARCH STATUS</Text>
        <Text style={s.title}>{caseLabel(c.state)}</Text>
        <Text style={s.muted}>
          Active donor search rings appear only while a request is verified and open.
        </Text>
      </View>
    )
  ) : null;

  return (
    <Page title="Blood request" navigation={navigation} job={job}>
      {job.loading ? (
        <View style={s.panel}>
          <Text style={s.muted}>Loading request status…</Text>
        </View>
      ) : !c ? (
        <View style={s.panel}>
          <Text style={s.muted}>
            {job.error ? 'Unable to load this request.' : 'Request unavailable or not authorized.'}
          </Text>
        </View>
      ) : (
        <>
          <View style={s.hero}>
            <View style={s.rowBetween}>
              <Badge label={caseLabel(c.state)} tone={caseTone(c.state)} />
              <Badge
                label={c.critical ? 'CRITICAL' : 'STANDARD'}
                tone={c.critical ? 'danger' : 'dark'}
              />
            </View>
            <Text style={s.heroText}>
              {c.group} / {c.product} · {c.filled} of {c.units} units confirmed
            </Text>
            <Text style={s.heroSub}>{c.bank}</Text>
          </View>

          <KpiStrip
            items={[
              { label: 'Confirmed units', value: c.filled, tone: 'success' },
              { label: 'Units remaining', value: Math.max(0, c.units - c.filled), tone: 'primary' },
              { label: 'Donors invited', value: c.notified, tone: 'neutral' },
              { label: 'Participating', value: c.accepted, tone: 'primary' },
            ]}
          />

          <TwoCol left={statusLeft} right={radarRight} ratio={1.1} />
        </>
      )}
    </Page>
  );
}

export function Donor({ navigation }) {
  const job = useJob('board');
  const d = job.data?.donor;
  const s = useStyles();
  const [group, setGroup] = useState('');
  const [last, setLast] = useState('');
  const [firstTime, setFirstTime] = useState(false);
  const [weightOk, setWeightOk] = useState(false);
  const [proof, setProof] = useState(null);
  const [opt, setOpt] = useState(false);
  const [push, setPush] = useState(false);

  const effectiveGroup = group || d?.group || '';
  const lastValue = firstTime ? '' : last;
  const shownLast = firstTime ? '' : last || d?.last || '';
  const rest = firstTime ? { valid: false, daysAgo: null, blocked: false, warning: false } : getDonorRestStatus(shownLast);

  const stepItems = [
    { label: 'Signed-in account', status: 'done' },
    { label: 'Optional evidence', status: proof || d?.proof ? 'done' : 'active' },
    { label: 'Hospital check-in', status: d?.available ? 'active' : 'pending' },
  ];

  const save = () =>
    job.run(async () => {
      let device = null;
      let installationId = null;
      if (push && remote()) {
        const tokenResult = await acquireLifelinePushToken();
        if (!tokenResult.ok) {
          throw Error(tokenResult.reason);
        }
        device = tokenResult.token;
        installationId = await getLifelineInstallationId();
      }
      const position = remote() ? await gps() : { lat: 0, lon: 0 };
      await life('donor', {
        ...position,
        group: effectiveGroup,
        last: firstTime ? null : last || d?.last || null,
        available: true,
        proof,
        device,
        ...(installationId ? { installationId } : {}),
      });
      navigation.goBack();
    });

  const formCol = (
    <View style={s.panel}>
      <Text style={s.over}>01 / BLOOD GROUP & ELIGIBILITY</Text>
      <Text style={s.muted}>
        Your signed-in account identifies you. Only the blood bank can confirm clinical suitability.
      </Text>
      <Text style={s.headingSm}>Blood group</Text>
      <Choice values={GROUPS} value={effectiveGroup} set={setGroup} grid />
      <Btn
        light={!firstTime}
        selected={firstTime}
        title={firstTime ? '✓ First-time donor / Never donated' : 'First-time donor / Never donated'}
        onPress={() => {
          const nextVal = !firstTime;
          setFirstTime(nextVal);
          if (nextVal) setLast('');
        }}
      />
      {!firstTime ? (
        <Field
          label="Last donation date, if known (YYYY-MM-DD)"
          value={lastValue}
          set={setLast}
          placeholder={d?.last || 'Leave blank if unknown'}
          hint="Clearing this field does not erase donation history stored on the server."
        />
      ) : (
        <Text style={s.muted}>No previous donation date entered in this draft.</Text>
      )}
      {rest.isFuture ? (
        <View style={s.panelDanger}>
          <Text style={s.warn}>Last donation date cannot be in the future.</Text>
        </View>
      ) : rest.blocked ? (
        <View style={s.panelDanger}>
          <Text style={s.warn}>
            Last donation was {rest.daysAgo} day{rest.daysAgo === 1 ? '' : 's'} ago — within the
            minimum 14-day SDP rest period (standard cooldown: 90 days Whole Blood / 14 days SDP).
          </Text>
        </View>
      ) : rest.warning ? (
        <View style={s.panelWarn}>
          <Text style={s.warnAmber}>
            Last donation was {rest.daysAgo} days ago. Standard rest is 90 days for Whole Blood /
            PRBC and 14 days for SDP — the blood bank confirms final eligibility.
          </Text>
        </View>
      ) : null}
      {d?.until ? (
        <View style={s.panelWarn}>
          <Text style={s.warnAmber}>
            Bank review date on file: {dateText(d.until)}
            {d?.deferred ? ' (activation paused until review date).' : ''}
          </Text>
        </View>
      ) : null}

      <Text style={s.over}>02 / OPTIONAL EVIDENCE</Text>
      <Text style={s.muted}>
        {proof
          ? 'Photo selected locally (not yet uploaded).'
          : d?.proof
            ? 'Previous evidence on file. A past card does not establish eligibility.'
            : 'Optional past donation card. Not required and does not establish eligibility.'}
      </Text>
      <Photo image={proof} set={setProof} />

      <Text style={s.over}>03 / CONSENT & ACTIVATION</Text>
      {Platform.OS !== 'web' ? (
        <View style={s.stackSm}>
          <Btn
            light={!push}
            selected={push}
            title={push ? '✓ Push alerts enabled' : 'Enable push alerts (optional)'}
            onPress={() => setPush(!push)}
          />
          <Text style={s.subtle}>
            Push requires a signed native build with an EAS project ID; in-app alerts stay active.
          </Text>
        </View>
      ) : null}
      <Btn
        light={!weightOk}
        selected={weightOk}
        title={weightOk ? '✓ I weigh 45 kg or more' : 'I weigh 45 kg or more'}
        onPress={() => setWeightOk(!weightOk)}
      />
      <Btn
        light={!opt}
        selected={opt}
        title={
          opt ? '✓ I agree to volunteer and share location' : 'Agree to volunteer and share location'
        }
        onPress={() => setOpt(!opt)}
      />
      <Btn
        disabled={!opt || !weightOk || rest.blocked || !effectiveGroup || job.busy || Boolean(d?.deferred)}
        title="Activate for 24 hours"
        onPress={save}
      />
    </View>
  );

  const infoCol = (
    <View style={s.panel}>
      <Text style={s.over}>HOW CHECK-IN & PRIVACY WORK</Text>
      <View style={s.panelMuted}>
        <Text style={s.textStrong}>1 · Signed-in account</Text>
        <Text style={s.muted}>
          Links invitations to your HealthMate account. No separate SMS verification is implied.
        </Text>
      </View>
      <View style={s.panelMuted}>
        <Text style={s.textStrong}>2 · Optional evidence</Text>
        <Text style={s.muted}>
          Uploading a past donation card helps context only. It is not clinical clearance.
        </Text>
      </View>
      <View style={s.panelMuted}>
        <Text style={s.textStrong}>3 · Hospital desk check-in</Text>
        <Text style={s.muted}>
          Show your single-use QR on arrival. Staff screen and confirm donation separately.
        </Text>
      </View>
      <View style={s.panelMint}>
        <Text style={s.textStrong}>Location & duration</Text>
        <Text style={s.muted}>
          Location is used only to match nearby verified requests for 24 hours. Exact coordinates
          are never shown to requesters. You can pause alerts anytime.
        </Text>
      </View>
    </View>
  );

  return (
    <Page title="Donor profile" navigation={navigation} job={job}>
      <StepBar steps={stepItems} />
      <TwoCol left={formCol} right={infoCol} ratio={1.25} />
    </Page>
  );
}

function Offer({ a, job }) {
  const s = useStyles();
  const { COLORS: C } = useAppTheme();
  const [qr, set] = useState(false);
  const distLabel = formatDistance(a.distance);
  const respond = (action) =>
    job.run(async () => {
      await life(`cases/${a.id}`, { action });
      if (action === 'accept') set(true);
    });
  return (
    <View style={s.panelMuted}>
      <View style={s.rowBetween}>
        <Badge
          label={
            a.state === 'OFFERED'
              ? 'Invitation'
              : a.state === 'ACCEPTED'
                ? 'Accepted'
                : 'Checked in'
          }
          tone={a.state === 'CHECKED_IN' ? 'success' : a.state === 'ACCEPTED' ? 'primary' : 'warning'}
        />
        {distLabel ? <Text style={s.muted}>{distLabel}</Text> : null}
      </View>
      <Text style={s.textStrong}>
        {a.group} · {a.product} · {a.units} unit{a.units === 1 ? '' : 's'}
      </Text>
      <Text style={s.muted}>
        {a.bank}
        {a.expires ? ` · Expires ${dateText(a.expires)}` : ''}
      </Text>
      {a.state === 'OFFERED' ? (
        <View style={s.row}>
          <Btn red title="Accept SOS" stretch onPress={() => respond('accept')} />
          <Btn light title="Can’t help" stretch onPress={() => respond('decline')} />
        </View>
      ) : a.token ? (
        <View style={s.stack}>
          <Btn
            icon={ScanLine}
            title={qr ? 'Hide check-in QR' : 'View check-in QR'}
            onPress={() => set(!qr)}
          />
          {qr ? (
            <View style={s.center}>
              <View style={s.qrFrame}>
                <QRCode
                  size={172}
                  quietZone={12}
                  color={C.qrInk}
                  backgroundColor={C.qrPaper}
                  value={a.token}
                />
              </View>
              <Text selectable style={s.muted}>
                {a.token}
              </Text>
            </View>
          ) : null}
          {job.data?.masked ? (
            <Btn
              icon={PhoneCall}
              title="Request masked call"
              onPress={() =>
                job.run(async () => {
                  await life(`bridge/donor/${a.id}`, {});
                  Alert.alert('Call requested', 'A masked call request does not confirm connection.');
                })
              }
            />
          ) : (
            <Text style={s.muted}>Masked calling unavailable — report to the blood desk.</Text>
          )}
          <Btn light title="Withdraw" onPress={() => respond('withdraw')} />
        </View>
      ) : (
        <Text style={s.text}>Checked in · awaiting blood bank assessment.</Text>
      )}
    </View>
  );
}

export function Incoming({ navigation, screen }) {
  const { session } = useAppData();
  const [offer, set] = useState(null);
  const [masked, setMasked] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [acceptedToken, setAcceptedToken] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const seen = useRef(new Set());
  const acceptedRef = useRef(false);
  const s = useStyles();
  const { COLORS: C } = useAppTheme();

  useEffect(() => {
    acceptedRef.current = accepted;
  }, [accepted]);

  useEffect(() => {
    let alive = true;
    if (
      session?.role !== 'patient' ||
      !session?.signedIn ||
      screen === 'Lifeline' ||
      !remote() ||
      !getAuthToken()
    ) {
      return undefined;
    }
    const poll = async () => {
      if (AppState.currentState !== 'active' || acceptedRef.current) return;
      try {
        const b = await life('inbox');
        if (!alive || acceptedRef.current) return;
        setMasked(Boolean(b.masked));
        set(b.alerts.find((a) => a.state === 'OFFERED' && !seen.current.has(a.id)) || null);
      } catch {
        if (alive && !acceptedRef.current) set(null);
      }
    };
    poll();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') poll();
    });
    const timer = setInterval(poll, 15000);
    return () => {
      alive = false;
      sub.remove();
      clearInterval(timer);
    };
  }, [session?.signedIn, session?.role, screen]);

  if (!offer || !session?.signedIn || screen === 'Lifeline' || !getAuthToken()) return null;

  const dismiss = () => {
    seen.current.add(offer.id);
    setAccepted(false);
    setAcceptedToken(null);
    setErr('');
    set(null);
  };

  const act = async (action) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const res = await life(`cases/${offer.id}`, { action });
      if (action === 'accept') {
        seen.current.add(offer.id);
        setAccepted(true);
        setAcceptedToken(res?.token || null);
      } else {
        dismiss();
      }
    } catch (e) {
      setErr(e.message || 'Could not update invitation.');
    } finally {
      setBusy(false);
    }
  };

  const requestCall = async () => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await life(`bridge/donor/${offer.id}`, {});
      Alert.alert('Call requested', 'A masked call request does not confirm connection.');
    } catch (e) {
      setErr(e.message || 'Call request failed.');
    } finally {
      setBusy(false);
    }
  };

  const distLabel = formatDistance(offer.distance);

  return (
    <Modal transparent animationType="fade" onRequestClose={dismiss}>
      <View style={s.shade}>
        <View style={s.sheet}>
          <ScrollView contentContainerStyle={s.sheetScroll} showsVerticalScrollIndicator={false}>
            <View style={s.rowBetween}>
              <Badge
                label={accepted ? 'Accepted' : 'Verified request'}
                tone={accepted ? 'success' : 'danger'}
              />
              {distLabel ? <Text style={s.muted}>{distLabel}</Text> : null}
            </View>
            <Text style={s.title}>
              {offer.group} · {offer.product}
              {offer.units != null ? ` · ${offer.units} unit${offer.units === 1 ? '' : 's'}` : ''}
            </Text>
            <Text style={s.text}>{offer.bank}</Text>
            {offer.expires ? (
              <Text style={s.muted}>
                Expires {dateText(offer.expires)} ({timeAgo(offer.expires)})
              </Text>
            ) : null}
            {err ? (
              <View style={s.panelDanger}>
                <Text accessibilityRole="alert" style={s.warn}>
                  {err}
                </Text>
              </View>
            ) : null}

            {accepted ? (
              <>
                {acceptedToken ? (
                  <View style={s.center}>
                    <View style={s.qrFrame}>
                      <QRCode
                        size={172}
                        quietZone={12}
                        color={C.qrInk}
                        backgroundColor={C.qrPaper}
                        value={acceptedToken}
                      />
                    </View>
                    <Text selectable style={s.muted}>
                      {acceptedToken}
                    </Text>
                    <Text style={s.subtle}>Single-use check-in QR for the blood bank desk.</Text>
                  </View>
                ) : (
                  <View style={s.panelWarn}>
                    <Text style={s.warnAmber}>
                      Check-in code unavailable — open Lifeline and refresh to view your QR.
                    </Text>
                  </View>
                )}
                {masked ? (
                  <Btn disabled={busy} icon={PhoneCall} title="Request masked call" onPress={requestCall} />
                ) : (
                  <Text style={s.muted}>Masked calling unavailable — report to the blood desk.</Text>
                )}
                <Btn
                  light
                  title="Open Lifeline"
                  onPress={() => {
                    dismiss();
                    navigation.navigate('Lifeline');
                  }}
                />
                <Btn title="Done" onPress={dismiss} />
              </>
            ) : (
              <>
                <Btn red disabled={busy} title="Accept SOS" onPress={() => act('accept')} />
                <Btn light disabled={busy} title="Can’t help" onPress={() => act('decline')} />
                <Btn neutral disabled={busy} title="Later" onPress={dismiss} />
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function Desk({ navigation }) {
  const [focusId,setFocusId]=useState(null);
  const job = useJob('board');
  const s = useStyles();
  const [issue, set] = useState(false);
  const cases = Array.isArray(job.data?.cases) ? job.data.cases : null;
  const metrics = computeDeskMetrics(cases);
  const pending = (cases || []).filter((c) => !c.external && c.state === 'PENDING');
  const activeCases = (cases || []).filter((c) => !c.external && c.state === 'VERIFIED');
  const externalCases = (cases || []).filter((c) => c.external);
  const otherCases = (cases || []).filter(
    (c) => !c.external && c.state !== 'PENDING' && c.state !== 'VERIFIED',
  );

  return (
    <Page title="Blood desk" overline="HOSPITAL PORTAL" navigation={navigation} job={job}>
      {job.loading ? (
        <View style={s.panel}>
          <Text style={s.muted}>Loading blood desk queue…</Text>
        </View>
      ) : job.data?.desk ? (
        <>
          <WorkspaceVoice enabled navigation={navigation} scope="desk" rows={cases||[]} grants={job.data}
            hint="Case number or blood group" onPick={row=>setFocusId(row.id)}/>
          {cases?.filter(c=>c.id===focusId).map(c=><View key={c.id}>
            <Btn title="Close selected case" light onPress={()=>setFocusId(null)}/>
            <DeskCase c={c} job={job}/>
          </View>)}
          <KpiStrip
            items={[
              { label: 'Active SOS', value: metrics?.activeSos ?? null, tone: 'danger' },
              { label: 'Pending Reviews', value: metrics?.pendingReviews ?? null, tone: 'warning' },
              { label: 'Fulfilled', value: metrics?.fulfilled ?? null, tone: 'success' },
            ]}
          />
          <View style={s.row}>
            <Btn title="+ Issue hospital-verified SOS" red onPress={() => set(true)} />
            {job.lastUpdated ? (
              <Text style={s.subtle}>Synced {timeAgo(job.lastUpdated)}</Text>
            ) : null}
          </View>

          <Modal visible={issue} animationType="slide" onRequestClose={() => set(false)}>
            <SafeAreaView style={s.safeRoot} edges={['top']}>
              <View style={s.top}>
                <View style={s.topInnerModal}>
                  <Text style={[s.title, s.grow]}>Issue hospital-verified SOS</Text>
                  <Btn compact neutral icon={X} title="Cancel" onPress={() => set(false)} />
                </View>
              </View>
              <ScrollView style={s.pageScroll} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
                {issue ? <RequestForm direct job={job} done={() => set(false)} /> : null}
              </ScrollView>
            </SafeAreaView>
          </Modal>

          <TwoCol
            ratio={1}
            left={
              <View style={s.stack}>
                <Text style={s.title}>Pending proof reviews ({pending.length})</Text>
                {!pending.length ? (
                  <View style={s.panel}>
                    <Text style={s.muted}>No pending requisition slips awaiting review.</Text>
                  </View>
                ) : (
                  pending.map((c) => <DeskCase key={c.id} c={c} job={job} />)
                )}
              </View>
            }
            right={
              <View style={s.stack}>
                <Text style={s.title}>Active verified SOS ({activeCases.length})</Text>
                {!activeCases.length ? (
                  <View style={s.panel}>
                    <Text style={s.muted}>No active verified broadcasts right now.</Text>
                  </View>
                ) : (
                  activeCases.map((c) => <DeskCase key={c.id} c={c} job={job} />)
                )}
              </View>
            }
          />

          {externalCases.length > 0 ? (
            <View style={s.stack}>
              <Text style={s.title}>External inter-bank requests ({externalCases.length})</Text>
              {externalCases.map((c) => (
                <DeskCase key={c.id} c={c} job={job} />
              ))}
            </View>
          ) : null}

          {otherCases.length > 0 ? (
            <View style={s.stack}>
              <Text style={s.title}>History & expired ({otherCases.length})</Text>
              {otherCases.map((c) => (
                <DeskCase key={c.id} c={c} job={job} />
              ))}
            </View>
          ) : null}
        </>
      ) : (
        <View style={s.panel}>
          <Text style={s.muted}>Requires an authorized hospital blood officer.</Text>
        </View>
      )}
    </Page>
  );
}

function CheckInCard({ token, index, c, act, busy }) {
  const s = useStyles();
  const [until, setUntil] = useState(() => defaultCooldownDate(c.product));
  const [units, setUnits] = useState('1');
  const parsedUnits = Number(units);
  const validUnits = Number.isInteger(parsedUnits) && parsedUnits >= 1 && parsedUnits <= 100;

  return (
    <View style={s.panelMuted}>
      <View style={s.rowBetween}>
        <Text style={s.textStrong}>
          Check-in {index + 1} · ···{token.slice(-6)}
        </Text>
        <Badge label="Arrived" tone="primary" />
      </View>
      <Field
        label="Next bank review (YYYY-MM-DD)"
        value={until}
        set={setUntil}
        hint={`Default: ${c.product === 'SDP' ? '14 days (SDP)' : '90 days'}. Editable by staff.`}
      />
      <Field label="Units actually received" numeric value={units} set={setUnits} />
      <View style={s.row}>
        <Btn
          title="Confirm donation"
          stretch
          disabled={busy || !validUnits}
          onPress={() => act('donated', { token, until, units: parsedUnits })}
        />
        <Btn
          light
          title="Defer without donation"
          stretch
          disabled={busy || !until.trim()}
          onPress={() => act('defer', { token, until })}
        />
      </View>
    </View>
  );
}

function DeskCase({ c, job }) {
  const s = useStyles();
  const [reason, set] = useState('');
  const [reserveUnits, setReserveUnits] = useState('1');
  const act = (action, extra = {}) => job.run(() => life(`cases/${c.id}`, { action, ...extra }));
  const parsedReserve = Number(reserveUnits);

  return (
    <View style={s.panel}>
      <View style={s.rowBetween}>
        <Badge label={caseLabel(c.state)} tone={caseTone(c.state)} />
        <Badge
          label={c.external ? 'External transfer' : c.critical ? 'CRITICAL' : 'STANDARD'}
          tone={c.external ? 'dark' : c.critical ? 'danger' : 'neutral'}
        />
      </View>
      <Text style={s.title}>
        {c.group} {c.product} · {c.filled} of {c.units} confirmed
      </Text>
      <Text style={s.muted}>
        {c.bank}
        {c.ward ? ` · ${c.ward}` : ''}
      </Text>
      {c.proof ? <Proof id={c.id} job={job} /> : null}
      {c.external ? (
        <>
          <Field
            label="Units to reserve for 30 minutes"
            value={reserveUnits}
            set={setReserveUnits}
            numeric
          />
          <Btn
            disabled={job.busy || !Number.isInteger(parsedReserve) || parsedReserve < 1}
            title={c.offers.length ? 'Release commitment' : 'Reserve units'}
            onPress={() => act(c.offers.length ? 'release' : 'reserve', { units: parsedReserve })}
          />
        </>
      ) : (
        <>
          {c.state === 'PENDING' ? (
            <Btn title="Approve and broadcast" disabled={job.busy} onPress={() => act('verify')} />
          ) : null}
          {c.state === 'EXPIRED' ? (
            <Btn title="Reverify request" disabled={job.busy} onPress={() => act('revalidate')} />
          ) : null}
          {c.state === 'VERIFIED' ? (
            <>
              <Text style={s.muted}>
                {c.accepted} participating · search ring {c.ring} km
              </Text>
              {c.offers.map((o) => (
                <Btn
                  key={o.bank}
                  disabled={job.busy}
                  title={`Confirm receipt of ${o.units} from ${o.name}`}
                  onPress={() => act('receive', { bank: o.bank })}
                />
              ))}
              <Scanner label="Scan donor check-in QR" onCode={(token) => act('scan', { token })} />
              {c.checks.map((token, i) => (
                <CheckInCard
                  key={token}
                  token={token}
                  index={i}
                  c={c}
                  act={act}
                  busy={job.busy}
                />
              ))}
            </>
          ) : null}
          {['PENDING', 'VERIFIED', 'EXPIRED'].includes(c.state) ? (
            <>
              <Field
                label="Reason for rejection or closure"
                value={reason}
                set={set}
                placeholder="Required to reject or close"
              />
              <Btn
                disabled={!reason.trim() || job.busy}
                light
                title={c.state === 'PENDING' ? 'Reject request' : 'Close case'}
                onPress={() => act(c.state === 'PENDING' ? 'reject' : 'close', { reason })}
              />
            </>
          ) : null}
        </>
      )}
    </View>
  );
}
