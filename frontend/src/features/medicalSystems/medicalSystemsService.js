import { API_ENDPOINTS, apiRequest, isRemoteEnabled } from '../../services/apiClient';
import {
  DEFAULT_HYD_COORDS,
  MEDICAL_SYSTEMS_CATALOG,
  MULTI_SYSTEM_DOCTORS_FALLBACK,
  MULTI_SYSTEM_HOSPITALS_FALLBACK,
  searchCareDirectoryLocal,
} from './medicalSystemsCatalog';

export const medicalSystemsService = {
  async getSystems() {
    if (isRemoteEnabled()) {
      try {
        const res = await apiRequest(API_ENDPOINTS.MEDICAL_SYSTEMS);
        if (Array.isArray(res?.systems) && res.systems.length > 0) {
          return res.systems;
        }
      } catch {
        // Offline / local fallback
      }
    }
    return MEDICAL_SYSTEMS_CATALOG.map((sys) => ({
      ...sys,
      doctorCount: MULTI_SYSTEM_DOCTORS_FALLBACK.filter((d) => d.medicalSystemKey === sys.key).length,
      hospitalCount: MULTI_SYSTEM_HOSPITALS_FALLBACK.filter((h) => h.supportedSystems.includes(sys.key)).length,
    }));
  },

  async searchCareDirectory({
    q = '',
    system = 'all',
    role = 'all',
    consultationMode = 'all',
    language = 'Any',
    availableToday = false,
    integratedOnly = false,
    maxFeeInr = null,
    userCoords = DEFAULT_HYD_COORDS,
    sort = 'relevance',
  } = {}) {
    if (isRemoteEnabled()) {
      try {
        const qs = new URLSearchParams();
        if (q && q.trim()) qs.set('q', q.trim());
        if (system && system !== 'all') qs.set('system', system);
        if (role && role !== 'all') qs.set('role', role);
        if (consultationMode && consultationMode !== 'all') {
          qs.set('consultation_mode', consultationMode.toLowerCase().replace('-', '_'));
        }
        if (language && language !== 'Any') qs.set('language', language);
        if (availableToday) qs.set('available_today', 'true');
        if (integratedOnly) qs.set('integrated_only', 'true');
        if (maxFeeInr != null) qs.set('max_fee_inr', String(maxFeeInr));
        if (userCoords?.latitude != null && userCoords?.longitude != null) {
          qs.set('lat', String(userCoords.latitude));
          qs.set('lng', String(userCoords.longitude));
        }
        if (sort) qs.set('sort', sort);
        const res = await apiRequest(`${API_ENDPOINTS.CARE_DIRECTORY_SEARCH}?${qs.toString()}`);
        if (res && Array.isArray(res.doctors)) {
          return res;
        }
      } catch {
        // Graceful fallback to local weighted engine
      }
    }
    return searchCareDirectoryLocal({
      q,
      system,
      role,
      consultationMode,
      language,
      availableToday,
      integratedOnly,
      maxFeeInr,
      userCoords,
      sort,
    });
  },
};
