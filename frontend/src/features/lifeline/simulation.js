// Device-only training data. Never forward a rehearsal to the real API.
export function simulate(previous, path, p, id) {
  const next = previous || {
    banks: { training: 'Training blood centre' },
    family: {},
    desk: 'training',
    pharmacy: 'training',
    cases: [],
    alerts: [],
    items: [],
    holds: [],
    donor: null,
    radar: [],
    masked: true,
  };
  const { cases, alerts, items } = next;
  const now = Date.now();
  next.holds = next.holds.filter((h) => Date.parse(h.expires) > now);
  const expires = (mins) => new Date(now + mins * 60000).toISOString();
  const guard = (ok) => {
    if (!ok) throw Error('This rehearsal changed. Refresh and try again.');
  };
  const syncDerived = () => {
    cases.forEach((c) => {
      const matched = alerts.filter(
        (a) => a.id === c.id && (a.state === 'ACCEPTED' || a.state === 'CHECKED_IN'),
      );
      c.accepted = matched.length;
      c.donors = matched.map((a, idx) => ({
        alias: `Donor #${idx + 1}`,
        distance: a.distance ?? null,
        state: a.state,
      }));
    });
    next.radar = cases
      .filter((c) => c.state === 'VERIFIED' && c.filled < c.units)
      .slice(0, 5)
      .map((c) => ({
        id: c.id,
        bank: c.bank,
        group: c.group,
        product: c.product,
        remaining: c.units - c.filled,
        critical: Boolean(c.critical),
        distance: next.donor?.lat != null && next.donor?.lon != null ? 1.2 : null,
      }));
    next.masked = true;
  };
  const notify = (c) => {
    if (c.state === 'VERIFIED' && next.donor?.available && c.group === next.donor.group && !c.invited) {
      c.invited = true;
      c.notified = 1;
      alerts.push({ ...c, bank: next.banks.training, state: 'OFFERED', distance: 1.2 });
    }
  };
  let result = { ok: true };
  if (path === 'cases') {
    const c = {
      ...p,
      proof: !!p.proof,
      bank: next.banks.training,
      id: id(),
      units: Number(p.units),
      state: p.direct ? 'VERIFIED' : 'PENDING',
      staff: true,
      offers: [],
      checks: [],
      ring: p.direct ? 5 : 0,
      notified: 0,
      accepted: 0,
      filled: 0,
    };
    guard(c.units > 0 && (c.direct || p.proof));
    cases.unshift(c);
    notify(c);
    result = { id: c.id };
  } else if (path === 'donor') {
    next.donor = {
      group: p.group,
      available: p.available,
      last: p.last,
      proof: !!p.proof,
      lat: p.lat,
      lon: p.lon,
    };
    cases.forEach(notify);
    if (!p.available) next.alerts = [];
  } else if (path.startsWith('cases/')) {
    const c = cases.find((v) => v.id === path.split('/')[1]);
    guard(c);
    if (path.endsWith('/proof')) throw Error('Rehearsals do not store medical photographs.');
    const a = alerts.find((v) => v.id === c.id);
    switch (p.action) {
      case 'verify':
        c.state = 'VERIFIED';
        c.ring = 5;
        notify(c);
        break;
      case 'reject':
        c.state = 'REJECTED';
        c.reason = p.reason;
        break;
      case 'accept':
        guard(a?.state === 'OFFERED');
        a.state = 'ACCEPTED';
        a.token = a.token || id();
        c.accepted++;
        result = { state: c.state, token: a.token };
        break;
      case 'withdraw':
      case 'decline':
        c.accepted = Math.max(0, c.accepted - 1);
        next.alerts = alerts.filter((v) => v !== a);
        result = { state: c.state };
        break;
      case 'scan':
        guard(a?.token && a.token === p.token);
        a.state = 'CHECKED_IN';
        a.token = null;
        c.checks = [id()];
        result = { state: c.state };
        break;
      case 'donated':
      case 'defer':
        guard(c.checks.includes(p.token));
        c.checks = [];
        if (p.action === 'donated') {
          c.filled += p.units;
          const cooldownDays = c.product === 'SDP' ? 14 : 90;
          const untilIso = p.until || new Date(now + cooldownDays * 86400000).toISOString().slice(0, 10);
          if (next.donor) {
            next.donor.last = new Date(now).toISOString().slice(0, 10);
            next.donor.until = untilIso;
          }
        } else if (next.donor) {
          guard(Boolean(p.until));
          next.donor.until = p.until;
        }
        if (next.donor) next.donor.available = false;
        next.alerts = [];
        if (c.filled >= c.units) c.state = 'FULFILLED';
        result = { state: c.state };
        break;
      case 'close':
        c.state = 'CLOSED';
        next.alerts = alerts.filter((v) => v !== a);
        break;
      default:
        guard(false);
    }
  } else if (path === 'stock' && p) {
    items.push({
      ...p,
      id: id(),
      store: 'Training pharmacy',
      always: true,
      version: 1,
      observed: new Date().toISOString(),
    });
  } else if (path === 'stock/count') {
    p.forEach((change) => {
      const lot = items.find((v) => v.id === change.id);
      guard(lot.version === change.version);
      lot.count = change.count;
      lot.version++;
      lot.observed = new Date().toISOString();
    });
  } else if (path === 'holds') {
    const lot = items.find((v) => v.id === p.id);
    guard(lot && lot.available >= p.units && p.units > 0 && p.version === lot.version && !lot.stale);
    result = { id: id(), lot: p.id, units: p.units, expires: expires(10) };
    next.holds.push(result);
    lot.version++;
  } else if (path.startsWith('holds/'))
    next.holds = next.holds.filter((v) => v.id !== path.split('/')[1]);
  else if (path === 'bridge/ambulance') {
    guard(next.ride && next.ride.state !== 'CANCELLED' && next.ride.state !== 'PATIENT_ARRIVED');
    result = { ok: true };
  } else if (path.startsWith('bridge/requester/')) {
    const cid = path.split('/')[2];
    const c = cases.find((v) => v.id === cid);
    syncDerived();
    guard(c && c.state === 'VERIFIED' && c.accepted > 0);
    result = { ok: true };
  } else if (path.startsWith('bridge/donor/')) {
    const cid = path.split('/')[2];
    const a = alerts.find((v) => v.id === cid && v.state === 'ACCEPTED');
    guard(a);
    result = { ok: true };
  } else if (path.startsWith('bridge/pharmacy/')) {
    const hid = path.split('/')[2];
    guard(next.holds.some((h) => h.id === hid));
    result = { ok: true };
  } else if (path.startsWith('beds/')) {
    guard(next.ride && next.ride.id === path.split('/')[1] || next.ride);
    const code = 'ER-HOLD-' + id().slice(-4).toUpperCase().replace(/[^A-F0-9]/g, 'A').padEnd(4, '0').slice(0, 4);
    next.ride.bed = expires(10);
    next.ride.handoverCode = code;
    result = { expires: next.ride.bed, handoverCode: code };
  } else if (path === 'transport') {
    next.ride = {
      id: id(),
      fleet: p.fleet,
      state: 'SIMULATION ONLY',
      vehicle: 'SIM-108',
      masked: true,
      handoverCode: null,
    };
    result = next.ride;
  } else if (path === 'track') {
    result = next.ride ? { ...next.ride, masked: true } : null;
  } else if (path !== 'board' && !path.startsWith('stock')) throw Error('Requires an online operator.');
  syncDerived();
  items.forEach((v) => {
    v.available =
      v.count - next.holds.filter((h) => h.lot === v.id).reduce((sum, h) => sum + h.units, 0);
    v.stale = now - Date.parse(v.observed) >= 900000;
  });
  if (!p) result = next;
  return { next, result };
}
