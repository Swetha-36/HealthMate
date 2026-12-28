import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Activity, Building2, ShieldAlert, Users } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { formatVitalValue } from '../../utils/vitalsEngine';

export default function CareModulesGrid({
  navigation,
  familyMemberCount = 0,
  familyAlertsCount = 0,
  latestBp = null,
  latestGlucose = null,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  const vitalsSub = latestBp
    ? `${formatVitalValue(latestBp)} mmHg`
    : latestGlucose
      ? `${formatVitalValue(latestGlucose)} mg/dL`
      : 'BP, Glucose & SpO2';

  const familySub =
    familyAlertsCount > 0
      ? `${familyMemberCount} members • ${familyAlertsCount} alert${familyAlertsCount === 1 ? '' : 's'}`
      : `${familyMemberCount} members`;

  const tiles = [
    {
      key: 'family',
      title: 'Family Hub',
      subtitle: familySub,
      route: 'FamilyHub',
      label: 'Open Family Hub',
      Icon: Users,
      danger: false,
    },
    {
      key: 'vitals',
      title: 'Vitals & Trends',
      subtitle: vitalsSub,
      route: 'Vitals',
      label: 'Open Vitals and Biomarker Trends',
      Icon: Activity,
      danger: false,
    },
    {
      key: 'hospitals',
      title: 'Nearby Hospitals',
      subtitle: '24/7 ER, beds & map',
      route: 'NearbyHospitals',
      label: 'Find nearby hospitals and beds',
      Icon: Building2,
      danger: false,
    },
    {
      key: 'sos',
      title: 'Emergency SOS',
      subtitle: 'Ambulance & QR',
      route: 'EmergencySos',
      label: 'Open Emergency SOS and Ambulance Dispatch',
      Icon: ShieldAlert,
      danger: true,
    },
  ];

  return (
    <View style={styles.grid}>
      {tiles.map((tile) => {
        const Icon = tile.Icon;
        return (
          <TouchableOpacity
            key={tile.key}
            activeOpacity={0.84}
            onPress={() => navigation.navigate(tile.route)}
            accessibilityRole="button"
            accessibilityLabel={tile.label}
            style={[
              styles.tile,
              tile.danger && styles.tileDangerCard,
              depthEnabled && LAYER_STYLES.card,
            ]}
          >
            <View
              style={[
                styles.iconWell,
                tile.danger ? styles.iconWellDanger : styles.iconWellMint,
                depthEnabled && (tile.danger ? LAYER_STYLES.tileDanger : LAYER_STYLES.tileMint),
              ]}
            >
              <Icon size={18} color={tile.danger ? COLORS.danger : COLORS.primary} />
            </View>
            <Text
              style={[styles.title, tile.danger && { color: COLORS.danger }]}
              numberOfLines={1}
            >
              {tile.title}
            </Text>
            <Text
              style={[styles.subtitle, tile.danger && { color: COLORS.danger }]}
              numberOfLines={1}
            >
              {tile.subtitle}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm + 2,
    },
    tile: {
      flexGrow: 1,
      flexBasis: '46%',
      minHeight: 102,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      justifyContent: 'space-between',
    },
    tileDangerCard: {
      backgroundColor: COLORS.dangerBg,
      borderColor: COLORS.pinkBorder,
    },
    iconWell: {
      width: 36,
      height: 36,
      borderRadius: RADIUS.sm,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: SPACING.xs + 2,
    },
    iconWellMint: {
      backgroundColor: COLORS.primaryLight,
    },
    iconWellDanger: {
      backgroundColor: COLORS.surface,
    },
    title: {
      ...TYPOGRAPHY.label,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    subtitle: {
      ...TYPOGRAPHY.caption,
      fontVariant: ['tabular-nums'],
      marginTop: 2,
    },
  })
);
