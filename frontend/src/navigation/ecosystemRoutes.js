const routes = new Map([
  ['blood_bank_staff', 'BloodBankPortal'],
  ['caretaker', 'CaretakerDashboard'],
  ...['service_provider','nurse','physiotherapist','lab_staff','pharmacy_staff'].map(role => [role,'ProviderDashboard']),
  ...['super_admin','finance_admin','operations_admin','verification_admin','support_admin'].map(role => [role,'AdminDashboard']),
]);

export function ecosystemRoute(role) {
  return routes.get(String(role || '').toLowerCase());
}
