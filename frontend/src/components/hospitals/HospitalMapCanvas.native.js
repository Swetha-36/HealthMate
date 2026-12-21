import React, { useEffect, useMemo, useRef } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { ExternalLink, LocateFixed, Minus, Navigation, Plus } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import {
  computeBoundingRegion,
  decodeGooglePolyline,
  openExternalMapDirections,
} from '../../utils/mapUtils';

export { openExternalMapDirections };

export default function HospitalMapCanvas({
  hospitals = [],
  userCoordinates = null,
  ambulanceCoordinates = null,
  selectedHospitalId = null,
  onSelectHospital,
  routePolyline = null,
  routeSummary = null,
  height = 240,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const mapRef = useRef(null);

  const initialRegion = useMemo(
    () =>
      computeBoundingRegion({
        hospitals,
        userCoordinates,
        ambulanceCoordinates,
      }),
    [hospitals, userCoordinates, ambulanceCoordinates]
  );

  const regionRef = useRef(initialRegion);

  useEffect(() => {
    regionRef.current = initialRegion;
    if (mapRef.current && typeof mapRef.current.animateToRegion === 'function') {
      mapRef.current.animateToRegion(initialRegion, 350);
    }
  }, [initialRegion]);

  const selectedHospital =
    hospitals.find((h) => h.id === selectedHospitalId) || hospitals[0] || null;

  const routeCoords = useMemo(() => {
    const decoded = decodeGooglePolyline(routePolyline);
    if (decoded.length >= 2) {
      return { coords: decoded, isGoogleRoute: true };
    }
    if (ambulanceCoordinates && userCoordinates) {
      return {
        coords: [ambulanceCoordinates, userCoordinates],
        isGoogleRoute: false,
      };
    }
    if (userCoordinates && selectedHospital?.coordinates) {
      return {
        coords: [userCoordinates, selectedHospital.coordinates],
        isGoogleRoute: false,
      };
    }
    return { coords: [], isGoogleRoute: false };
  }, [routePolyline, ambulanceCoordinates, userCoordinates, selectedHospital]);

  const handleZoom = (factor) => {
    const current = regionRef.current || initialRegion;
    const next = {
      ...current,
      latitudeDelta: Math.max(0.004, Math.min(2.0, current.latitudeDelta * factor)),
      longitudeDelta: Math.max(0.004, Math.min(2.0, current.longitudeDelta * factor)),
    };
    regionRef.current = next;
    mapRef.current?.animateToRegion(next, 250);
  };

  const handleResetCenter = () => {
    regionRef.current = initialRegion;
    mapRef.current?.animateToRegion(initialRegion, 300);
  };

  return (
    <View style={styles.wrapper}>
      <View style={[styles.mapContainer, { height }]}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFillObject}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_GOOGLE}
          initialRegion={initialRegion}
          showsUserLocation={Boolean(userCoordinates)}
          showsMyLocationButton={false}
          showsCompass
          toolbarEnabled={false}
          onRegionChangeComplete={(r) => {
            regionRef.current = r;
          }}
        >
          {routeCoords.coords.length >= 2 ? (
            <Polyline
              coordinates={routeCoords.coords}
              strokeColor={ambulanceCoordinates ? COLORS.danger : COLORS.primary}
              strokeWidth={routeCoords.isGoogleRoute ? 4 : 3}
              lineDashPattern={routeCoords.isGoogleRoute ? undefined : [8, 6]}
            />
          ) : null}

          {userCoordinates && typeof userCoordinates.latitude === 'number' ? (
            <Marker
              coordinate={userCoordinates}
              title="Your Location"
              description="Current patient position"
              pinColor={COLORS.navyPrimary}
            />
          ) : null}

          {ambulanceCoordinates && typeof ambulanceCoordinates.latitude === 'number' ? (
            <Marker
              coordinate={ambulanceCoordinates}
              title="Assigned Ambulance"
              description="Live EMS vehicle telemetry"
              pinColor={COLORS.danger}
            />
          ) : null}

          {hospitals.map((h) => {
            if (!h?.coordinates || typeof h.coordinates.latitude !== 'number') return null;
            const isSelected = h.id === selectedHospital?.id;
            const distText = typeof h.distanceKm === 'number' ? `${h.distanceKm} km away` : h.city;
            return (
              <Marker
                key={h.id}
                coordinate={h.coordinates}
                title={h.name}
                description={`${distText} • ${h.isOpen ? 'Open' : 'Closed'}`}
                pinColor={isSelected ? COLORS.primary : h.emergencyAvailable ? '#006E66' : COLORS.navySecondary}
                onPress={() => onSelectHospital?.(h)}
              />
            );
          })}
        </MapView>

        <View style={styles.zoomControls}>
          <TouchableOpacity
            onPress={() => handleZoom(0.55)}
            style={styles.zoomBtn}
            accessibilityRole="button"
            accessibilityLabel="Zoom in map"
          >
            <Plus size={15} color={COLORS.navyPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleZoom(1.65)}
            style={styles.zoomBtn}
            accessibilityRole="button"
            accessibilityLabel="Zoom out map"
          >
            <Minus size={15} color={COLORS.navyPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleResetCenter}
            style={styles.zoomBtn}
            accessibilityRole="button"
            accessibilityLabel="Center map"
          >
            <LocateFixed size={15} color={COLORS.primary} />
          </TouchableOpacity>
        </View>
      </View>

      {selectedHospital ? (
        <View style={styles.selectedBar}>
          <View style={styles.selectedMeta}>
            <Text style={styles.selectedTitle} numberOfLines={1}>
              {selectedHospital.name}
            </Text>
            <Text style={styles.selectedSub} numberOfLines={1}>
              {routeSummary?.distanceKm
                ? `${routeSummary.distanceKm} km (${routeSummary.etaMinutes || '—'} min drive)`
                : typeof selectedHospital.distanceKm === 'number'
                  ? `${selectedHospital.distanceKm} km away`
                  : selectedHospital.city || ''}
              {` • ${selectedHospital.bedSummary?.availableBeds ?? 0} beds available`}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() =>
              openExternalMapDirections(
                selectedHospital.coordinates,
                `${selectedHospital.name}, ${selectedHospital.address}`
              )
            }
            style={styles.navBtn}
            accessibilityRole="button"
            accessibilityLabel="Navigate in Google Maps"
          >
            <Navigation size={13} color={COLORS.textInverse} />
            <Text style={styles.navBtnText}>Navigate</Text>
            <ExternalLink size={12} color={COLORS.textInverse} />
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
  wrapper: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  mapContainer: {
    position: 'relative',
    width: '100%',
    backgroundColor: COLORS.primaryLight,
  },
  zoomControls: {
    position: 'absolute',
    right: 10,
    top: 10,
    gap: 6,
  },
  zoomBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.subtle,
  },
  selectedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: SPACING.sm,
  },
  selectedMeta: {
    flex: 1,
    minWidth: 0,
  },
  selectedTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  selectedSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryFill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  navBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
}));
