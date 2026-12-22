import React, { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { Building2 } from 'lucide-react-native';
import { RADIUS, useAppTheme, createThemedStyles } from '../../constants/theme';
import { resolveHospitalPhoto } from '../../utils/hospitalMedia';

export default function HospitalPhoto({
  hospital,
  sourceOverride = null,
  width = 64,
  height = 64,
  borderRadius = RADIUS.md,
  iconSize = 24,
  style,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { primary, fallback } = resolveHospitalPhoto(hospital);
  const initialSource = sourceOverride || primary;

  const [useFallback, setUseFallback] = useState(false);
  const [failedAll, setFailedAll] = useState(false);
  const [loading, setLoading] = useState(Boolean(initialSource?.uri));

  const activeSource = useFallback ? fallback : initialSource;

  const handleError = () => {
    setLoading(false);
    if (!useFallback && fallback) {
      setUseFallback(true);
    } else {
      setFailedAll(true);
    }
  };

  if (!activeSource || failedAll) {
    return (
      <View
        style={[
          styles.placeholder,
          { width, height, borderRadius },
          style,
        ]}
        accessibilityLabel={`${hospital?.name || 'Hospital'} placeholder photo`}
      >
        <Building2 size={iconSize} color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.frame, { width, height, borderRadius }, style]}>
      <Image
        source={activeSource}
        style={{ width: '100%', height: '100%', borderRadius }}
        resizeMode="cover"
        onLoadStart={() => {
          if (activeSource?.uri) setLoading(true);
        }}
        onLoadEnd={() => setLoading(false)}
        onError={handleError}
        accessibilityLabel={`${hospital?.name || 'Hospital'} photo`}
      />
      {loading ? (
        <View style={styles.loaderOverlay}>
          <ActivityIndicator size="small" color={COLORS.primary} />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  frame: {
    overflow: 'hidden',
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  placeholder: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
  },
}));
