import { SERVICE_ROUTE_NAMES } from '../constants/servicesConfig';

const ALLOWED_TAB_ROUTES = new Set([
  'Home',
  'Medicines',
  'HealthRecords',
  'Appointments',
  'Profile',
]);

const ALLOWED_STACK_ROUTES = new Set([
  SERVICE_ROUTE_NAMES.MEDICAL_CARE,
  SERVICE_ROUTE_NAMES.HOME_HEALTHCARE,
  SERVICE_ROUTE_NAMES.PHARMACY,
  SERVICE_ROUTE_NAMES.DIAGNOSTICS,
  SERVICE_ROUTE_NAMES.FAMILY_CARE,
  SERVICE_ROUTE_NAMES.EMERGENCY_SERVICES,
  'NearbyHospitals',
  'HospitalDetails',
  'EmergencyCard',
  'EmergencySos',
  'FamilyHub',
  'RecoveryAtHome',
  'AddMedicine',
  'MedicineHistory',
  'Notifications',
  'EditProfile',
]);

/**
 * Safely navigates to an allowlisted HealthMate destination from the services
 * drawer or any service landing page. Never permits arbitrary route strings.
 *
 * @param {any} navigation
 * @param {{ targetType?: 'stack' | 'tab', route?: string, params?: object }} destination
 * @returns {boolean}
 */
export function navigateToServiceDestination(navigation, destination) {
  if (!navigation?.navigate || !destination?.route) return false;

  if (destination.targetType === 'tab') {
    if (!ALLOWED_TAB_ROUTES.has(destination.route)) return false;
    navigation.navigate('MainTabs', {
      screen: destination.route,
      params: destination.params,
    });
    return true;
  }

  if (!ALLOWED_STACK_ROUTES.has(destination.route)) return false;
  navigation.navigate(destination.route, destination.params);
  return true;
}
