import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { ExternalLink, LocateFixed, Minus, Navigation, Plus } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { decodeGooglePolyline, openExternalMapDirections } from '../../utils/mapUtils';

export { openExternalMapDirections };

const CANVAS_W = 340;
const CANVAS_H = 220;
const PAD = 28;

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
  const [webMode, setWebMode] = useState('google'); // 'google' | 'pins'
  const [zoomFactor, setZoomFactor] = useState(1);

  const selectedHospital =
    hospitals.find((h) => h.id === selectedHospitalId) || hospitals[0] || null;

  const googleZoom = Math.max(11, Math.min(18, Math.round(13 + (zoomFactor - 1) * 2)));

  const embedUrl = useMemo(() => {
    if (userCoordinates && selectedHospital?.coordinates) {
      return `https://maps.google.com/maps?saddr=${userCoordinates.latitude},${userCoordinates.longitude}&daddr=${selectedHospital.coordinates.latitude},${selectedHospital.coordinates.longitude}&z=${googleZoom}&output=embed`;
    }
    const focusCoords =
      selectedHospital?.coordinates ||
      ambulanceCoordinates ||
      userCoordinates || { latitude: 39.7995, longitude: -89.6448 };
    return `https://maps.google.com/maps?q=${focusCoords.latitude},${focusCoords.longitude}&z=${googleZoom}&output=embed`;
  }, [userCoordinates, selectedHospital, ambulanceCoordinates, googleZoom]);

  const points = useMemo(() => {
    const all = [];
    if (userCoordinates && typeof userCoordinates.latitude === 'number') {
      all.push({ lat: userCoordinates.latitude, lng: userCoordinates.longitude });
    }
    if (ambulanceCoordinates && typeof ambulanceCoordinates.latitude === 'number') {
      all.push({ lat: ambulanceCoordinates.latitude, lng: ambulanceCoordinates.longitude });
    }
    hospitals.forEach((h) => {
      if (h?.coordinates && typeof h.coordinates.latitude === 'number') {
        all.push({ lat: h.coordinates.latitude, lng: h.coordinates.longitude });
      }
    });

    if (all.length === 0) {
      return { project: () => ({ x: CANVAS_W / 2, y: CANVAS_H / 2 }) };
    }

    const lats = all.map((p) => p.lat);
    const lngs = all.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;
    const spanLat = Math.max(0.015, (maxLat - minLat) * 1.35) / zoomFactor;
    const spanLng = Math.max(0.015, (maxLng - minLng) * 1.35) / zoomFactor;

    const project = (coords) => {
      if (!coords || typeof coords.latitude !== 'number' || typeof coords.longitude !== 'number') {
        return null;
      }
      const normX = (coords.longitude - (centerLng - spanLng / 2)) / spanLng;
      const normY = 1 - (coords.latitude - (centerLat - spanLat / 2)) / spanLat;
      return {
        x: Math.max(PAD, Math.min(CANVAS_W - PAD, PAD + normX * (CANVAS_W - PAD * 2))),
        y: Math.max(PAD, Math.min(CANVAS_H - PAD, PAD + normY * (CANVAS_H - PAD * 2))),
      };
    };
    return { project };
  }, [hospitals, userCoordinates, ambulanceCoordinates, zoomFactor]);

  const userPt = points.project(userCoordinates);
  const ambPt = points.project(ambulanceCoordinates);
  const selectedPt = selectedHospital ? points.project(selectedHospital.coordinates) : null;
  const decodedRoutePts = useMemo(
    () => decodeGooglePolyline(routePolyline).map((c) => points.project(c)).filter(Boolean),
    [routePolyline, points]
  );

  return (
    <View style={styles.wrapper}>
      <View style={styles.modeBar}>
        <TouchableOpacity
          onPress={() => setWebMode('google')}
          style={[styles.modePill, webMode === 'google' && styles.modePillActive]}
        >
          <Text style={[styles.modeText, webMode === 'google' && styles.modeTextActive]}>
            Google Map
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setWebMode('pins')}
          style={[styles.modePill, webMode === 'pins' && styles.modePillActive]}
        >
          <Text style={[styles.modeText, webMode === 'pins' && styles.modeTextActive]}>
            All Markers ({hospitals.length})
          </Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.canvasBox, { height }]}>
        {webMode === 'google' ? (
          <iframe
            title="HealthMate Google Map"
            src={embedUrl}
            style={{ width: '100%', height: '100%', border: 0 }}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : (
          <Svg width="100%" height="100%" viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}>
            <Rect x="0" y="0" width={CANVAS_W} height={CANVAS_H} fill={COLORS.primaryLight} />
            <Path d={`M0 55 L${CANVAS_W} 72`} stroke={COLORS.surface} strokeWidth="6" />
            <Path d={`M0 155 L${CANVAS_W} 138`} stroke={COLORS.surface} strokeWidth="5" />
            <Path d={`M88 0 L108 ${CANVAS_H}`} stroke={COLORS.surface} strokeWidth="6" />
            <Path d={`M240 0 L215 ${CANVAS_H}`} stroke={COLORS.surface} strokeWidth="5" />

            {decodedRoutePts.length >= 2 ? (
              <Path
                d={decodedRoutePts.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x} ${pt.y}`).join(' ')}
                stroke={COLORS.primary}
                strokeWidth="3.5"
                fill="none"
              />
            ) : null}

            {ambPt && userPt ? (
              <Line
                x1={ambPt.x}
                y1={ambPt.y}
                x2={userPt.x}
                y2={userPt.y}
                stroke={COLORS.danger}
                strokeWidth="3"
                strokeDasharray="6 4"
              />
            ) : null}
            {!decodedRoutePts.length && userPt && selectedPt ? (
              <Line
                x1={userPt.x}
                y1={userPt.y}
                x2={selectedPt.x}
                y2={selectedPt.y}
                stroke={COLORS.primary}
                strokeWidth="2.5"
                strokeDasharray="5 4"
              />
            ) : null}

            {hospitals.map((h) => {
              const pt = points.project(h.coordinates);
              if (!pt) return null;
              const isSelected = h.id === selectedHospital?.id;
              return (
                <G key={h.id} onPress={() => onSelectHospital?.(h)}>
                  <Circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 10 : 8}
                    fill={h.emergencyAvailable ? COLORS.primary : COLORS.navySecondary}
                    stroke={COLORS.surface}
                    strokeWidth="2.5"
                  />
                  <SvgText
                    x={pt.x}
                    y={pt.y - 13}
                    fontSize="9"
                    fontWeight="700"
                    fill={COLORS.navyPrimary}
                    textAnchor="middle"
                  >
                    {h.name.split(' ').slice(0, 2).join(' ')}
                  </SvgText>
                </G>
              );
            })}

            {userPt ? (
              <G>
                <Circle
                  cx={userPt.x}
                  cy={userPt.y}
                  r="7.5"
                  fill={COLORS.navyPrimary}
                  stroke={COLORS.surface}
                  strokeWidth="2.5"
                />
                <SvgText
                  x={userPt.x}
                  y={userPt.y + 18}
                  fontSize="9"
                  fontWeight="700"
                  fill={COLORS.navyPrimary}
                  textAnchor="middle"
                >
                  You
                </SvgText>
              </G>
            ) : null}

            {ambPt ? (
              <G>
                <Circle
                  cx={ambPt.x}
                  cy={ambPt.y}
                  r="8.5"
                  fill={COLORS.danger}
                  stroke={COLORS.surface}
                  strokeWidth="2.5"
                />
                <SvgText
                  x={ambPt.x}
                  y={ambPt.y - 13}
                  fontSize="9"
                  fontWeight="800"
                  fill={COLORS.danger}
                  textAnchor="middle"
                >
                  Ambulance
                </SvgText>
              </G>
            ) : null}
          </Svg>
        )}

        <View style={styles.zoomControls}>
          <TouchableOpacity
            onPress={() => setZoomFactor((z) => Math.min(2.5, z + 0.5))}
            style={styles.zoomBtn}
            accessibilityLabel="Zoom in map"
          >
            <Plus size={15} color={COLORS.navyPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setZoomFactor((z) => Math.max(0.5, z - 0.5))}
            style={styles.zoomBtn}
            accessibilityLabel="Zoom out map"
          >
            <Minus size={15} color={COLORS.navyPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setZoomFactor(1)}
            style={styles.zoomBtn}
            accessibilityLabel="Reset map zoom"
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
  modeBar: {
    flexDirection: 'row',
    gap: 6,
    padding: 8,
    backgroundColor: COLORS.surfaceSubtle,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  modePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modePillActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primaryFill,
  },
  modeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modeTextActive: {
    color: COLORS.textInverse,
  },
  canvasBox: {
    position: 'relative',
    width: '100%',
  },
  zoomControls: {
    position: 'absolute',
    right: 10,
    top: 10,
    gap: 6,
  },
  zoomBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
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
