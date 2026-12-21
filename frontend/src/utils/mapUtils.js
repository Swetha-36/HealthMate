import { Linking, Platform } from 'react-native';

export function openExternalMapDirections(coords, label = 'Hospital') {
  if (!coords || typeof coords.latitude !== 'number' || typeof coords.longitude !== 'number') {
    return;
  }
  const q = encodeURIComponent(label);
  const url = Platform.select({
    ios: `maps:0,0?q=${q}@${coords.latitude},${coords.longitude}`,
    android: `google.navigation:q=${coords.latitude},${coords.longitude}`,
    default: `https://www.google.com/maps/dir/?api=1&destination=${coords.latitude},${coords.longitude}`,
  });
  Linking.openURL(url).catch(() => {
    Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${coords.latitude},${coords.longitude}`
    ).catch(() => {});
  });
}

/**
 * Decodes a Google Routes API encoded polyline string into react-native-maps coordinates.
 */
export function decodeGooglePolyline(encoded) {
  if (!encoded || typeof encoded !== 'string') return [];
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return points;
}

export function computeBoundingRegion({
  hospitals = [],
  userCoordinates = null,
  ambulanceCoordinates = null,
} = {}) {
  const coords = [];
  if (userCoordinates && typeof userCoordinates.latitude === 'number') {
    coords.push(userCoordinates);
  }
  if (ambulanceCoordinates && typeof ambulanceCoordinates.latitude === 'number') {
    coords.push(ambulanceCoordinates);
  }
  hospitals.forEach((h) => {
    if (h?.coordinates && typeof h.coordinates.latitude === 'number') {
      coords.push(h.coordinates);
    }
  });

  if (coords.length === 0) {
    return {
      latitude: 39.7995,
      longitude: -89.6448,
      latitudeDelta: 0.06,
      longitudeDelta: 0.06,
    };
  }

  const lats = coords.map((c) => c.latitude);
  const lngs = coords.map((c) => c.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(0.02, (maxLat - minLat) * 1.45),
    longitudeDelta: Math.max(0.02, (maxLng - minLng) * 1.45),
  };
}
