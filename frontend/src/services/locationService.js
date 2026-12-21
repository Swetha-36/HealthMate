import * as Location from 'expo-location';
import { STORAGE_KEYS, storageService } from './storageService';

/**
 * Location service wrapping expo-location with safe permission handling,
 * single-shot GPS reads, battery-friendly live tracking, and manual city/area/PIN lookup.
 */
export const locationService = {
  async getPermissionStatus() {
    try {
      const { status, canAskAgain } = await Location.getForegroundPermissionsAsync();
      return {
        granted: status === 'granted',
        status,
        canAskAgain: Boolean(canAskAgain),
      };
    } catch (error) {
      return {
        granted: false,
        status: 'unavailable',
        canAskAgain: false,
        error: error.message,
      };
    }
  },

  async requestLocationPermission() {
    try {
      const current = await Location.getForegroundPermissionsAsync();
      if (current.status === 'granted') {
        return { granted: true, status: 'granted', canAskAgain: true };
      }
      const { status, canAskAgain } = await Location.requestForegroundPermissionsAsync();
      return {
        granted: status === 'granted',
        status,
        canAskAgain: Boolean(canAskAgain),
      };
    } catch (error) {
      return {
        granted: false,
        status: 'unavailable',
        canAskAgain: false,
        error: error.message || 'Location permission unavailable.',
      };
    }
  },

  async getSavedLocation() {
    return storageService.getItem(STORAGE_KEYS.LAST_KNOWN_LOCATION, null);
  },

  async saveManualLocation(locationInfo) {
    const payload = {
      latitude: Number(locationInfo.latitude),
      longitude: Number(locationInfo.longitude),
      label: locationInfo.label || locationInfo.city || 'Selected Location',
      city: locationInfo.city || '',
      area: locationInfo.area || '',
      pinCode: locationInfo.pinCode || '',
      source: locationInfo.source || 'MANUAL',
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.LAST_KNOWN_LOCATION, payload);
    return payload;
  },

  /**
   * Retrieves the current GPS position if permission is granted (or requested once).
   * Handles GPS unavailable and permission denied states gracefully.
   */
  async getCurrentGpsLocation({ askPermission = false } = {}) {
    let perm = await this.getPermissionStatus();
    if (!perm.granted && askPermission && perm.canAskAgain) {
      perm = await this.requestLocationPermission();
    }

    if (!perm.granted) {
      return {
        ok: false,
        permissionDenied: true,
        status: perm.status,
        canAskAgain: perm.canAskAgain,
        error:
          'Location permission is denied. Select your city, area, or PIN code manually below.',
      };
    }

    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? null,
        speed: pos.coords.speed ?? null,
        heading: pos.coords.heading ?? null,
      };

      let label = `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`;
      let city = '';
      let area = '';
      let pinCode = '';

      try {
        const geo = await Location.reverseGeocodeAsync({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
        if (Array.isArray(geo) && geo[0]) {
          city = geo[0].city || geo[0].subregion || '';
          area = geo[0].district || geo[0].street || '';
          pinCode = geo[0].postalCode || '';
          label = [area, city, pinCode].filter(Boolean).join(', ') || label;
        }
      } catch {
        // Reverse geocoding can be unavailable on web or simulators
      }

      const saved = {
        ...coords,
        label,
        city,
        area,
        pinCode,
        source: 'GPS',
        updatedAt: new Date().toISOString(),
      };
      await storageService.setItem(STORAGE_KEYS.LAST_KNOWN_LOCATION, saved);
      return { ok: true, location: saved };
    } catch (error) {
      return {
        ok: false,
        gpsUnavailable: true,
        error: error.message || 'GPS signal unavailable right now. Choose a city or area manually.',
      };
    }
  },

  /**
   * Resolves a manual city, area, or PIN query against known hospital hubs or device geocoding.
   */
  async resolveManualQuery(queryText, hospitals = []) {
    const q = String(queryText || '').trim().toLowerCase();
    if (!q) {
      throw new Error('Enter a city, area, or PIN code.');
    }

    const matchedHospital = (hospitals || []).find((h) => {
      const hay = `${h.city || ''} ${h.area || ''} ${h.pinCode || ''} ${h.address || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (matchedHospital?.coordinates) {
      return this.saveManualLocation({
        latitude: matchedHospital.coordinates.latitude,
        longitude: matchedHospital.coordinates.longitude,
        label: [matchedHospital.area, matchedHospital.city, matchedHospital.pinCode]
          .filter(Boolean)
          .join(', '),
        city: matchedHospital.city,
        area: matchedHospital.area,
        pinCode: matchedHospital.pinCode,
        source: 'MANUAL_MATCH',
      });
    }

    try {
      const results = await Location.geocodeAsync(queryText.trim());
      if (Array.isArray(results) && results[0]) {
        return this.saveManualLocation({
          latitude: results[0].latitude,
          longitude: results[0].longitude,
          label: queryText.trim(),
          city: queryText.trim(),
          source: 'GEOCODED',
        });
      }
    } catch {
      // Geocoding not supported on all runtimes (e.g. web without API key)
    }

    return null;
  },

  /**
   * Subscribes to real-time GPS location updates with battery-conscious intervals.
   */
  async startLiveLocationWatch(onUpdate, { timeInterval = 5000, distanceInterval = 15 } = {}) {
    const perm = await this.requestLocationPermission();
    if (!perm.granted) {
      throw new Error('Location permission denied. Enable GPS to broadcast live location.');
    }
    return Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval,
        distanceInterval,
      },
      (loc) => {
        onUpdate({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
          speedKmh:
            typeof loc.coords.speed === 'number' && loc.coords.speed >= 0
              ? Math.round(loc.coords.speed * 3.6 * 10) / 10
              : null,
          heading: loc.coords.heading ?? null,
          timestamp: new Date(loc.timestamp || Date.now()).toISOString(),
        });
      }
    );
  },
};
