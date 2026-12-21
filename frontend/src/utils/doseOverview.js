// The schedule service owns status and chronological ordering. Selection never records a dose.
export function doseOverview(doses, selectedKey = null) {
  const pending = doses.filter((d) => ['Pending', 'Scheduled', 'Unconfirmed'].includes(d.status));
  const taken = doses.filter((d) => d.status === 'Taken').length;
  const selected =
    doses.find((d) => d.doseKey === selectedKey) ??
    doses.find((d) => d.status === 'Pending') ??
    doses.find((d) => ['Unconfirmed', 'Snoozed', 'Scheduled'].includes(d.status)) ??
    doses[doses.length - 1] ??
    null;
  return {
    selected,
    taken,
    pending: pending.length,
    percent: doses.length ? Math.round((100 * taken) / doses.length) : 0,
  };
}
