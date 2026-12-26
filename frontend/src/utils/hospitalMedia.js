import { getEffectiveApiBaseUrl } from '../services/apiClient';

const LOCAL_HOSPITAL_PHOTO_MAP = {
  hosp_st_jude: require('../../assets/images/hospitals/hosp_st_jude.jpg'),
  hosp_heartcare: require('../../assets/images/hospitals/hosp_heartcare.jpg'),
  hosp_clearview: require('../../assets/images/hospitals/hosp_clearview.jpg'),
  hosp_vitalis: require('../../assets/images/hospitals/hosp_vitalis.jpg'),
  hosp_meadowbrook: require('../../assets/images/hospitals/hosp_meadowbrook.jpg'),
  hosp_ped_rainbow: require('../../assets/images/hospitals/hosp_heartcare.jpg'),
  hosp_ped_st_jude_kids: require('../../assets/images/hospitals/hosp_st_jude.jpg'),
  hosp_ped_brightsteps: require('../../assets/images/hospitals/hosp_meadowbrook.jpg'),
  hosp_ped_vitalis_children: require('../../assets/images/hospitals/hosp_vitalis.jpg'),
  hosp_ped_littlesmiles: require('../../assets/images/hospitals/hosp_clearview.jpg'),
};

function resolveAbsoluteMediaUrl(uriOrPath) {
  if (!uriOrPath || typeof uriOrPath !== 'string') return null;
  if (/^https?:\/\//i.test(uriOrPath) || uriOrPath.startsWith('data:') || uriOrPath.startsWith('file:')) {
    return uriOrPath;
  }
  if (uriOrPath.startsWith('/api/v1/')) {
    const origin = getEffectiveApiBaseUrl().replace(/\/api\/v1\/?$/, '');
    return `${origin}${uriOrPath}`;
  }
  return uriOrPath;
}

/**
 * Resolves the primary hospital image source and distinct fallback photo for a hospital:
 * 1. Prefers live Google Places Photo / uploaded hospital photo URI when available.
 * 2. Falls back to the hospital's matching bundled asset by hospital ID.
 */
export function resolveHospitalPhoto(hospital) {
  const localAsset = hospital?.id ? LOCAL_HOSPITAL_PHOTO_MAP[hospital.id] || null : null;
  const remoteCandidate =
    hospital?.photoUrl ||
    hospital?.photos?.[0]?.url ||
    hospital?.photos?.[0]?.uri ||
    hospital?.logoUri ||
    null;
  const absoluteRemote = resolveAbsoluteMediaUrl(remoteCandidate);

  if (absoluteRemote) {
    return {
      primary: { uri: absoluteRemote },
      fallback: localAsset,
    };
  }

  return {
    primary: localAsset,
    fallback: null,
  };
}

export function getHospitalGallerySources(hospital) {
  const gallery = [];
  const seen = new Set();

  (hospital?.photos || []).forEach((p, idx) => {
    const uri = resolveAbsoluteMediaUrl(p?.url || p?.uri);
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      gallery.push({
        id: p.id || `photo_${idx}`,
        source: { uri },
        caption: p.caption || p.attribution || hospital?.name || 'Hospital Facility',
      });
    }
  });

  if (gallery.length === 0) {
    const resolved = resolveHospitalPhoto(hospital);
    if (resolved.primary) {
      gallery.push({
        id: `hero_${hospital?.id || 'hospital'}`,
        source: resolved.primary,
        caption: hospital?.name || 'Hospital Exterior',
      });
    }
  }
  return gallery;
}
