import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useAppTheme } from '../../constants/theme';
import { isVisualDepthEnabled } from '../../constants/featureFlags';

// Original 700 × 285 prototype artwork, shared by all navy surfaces.
const curves = Array.from({ length: 22 }, (_, i) => (
  <React.Fragment key={i}>
    <Path
      fill="none"
      stroke="#69d6c6"
      strokeWidth={0.85}
      strokeOpacity={(0.14 + i * 0.013) * 0.53}
      d={`M -20 ${217 + i * 4} C 240 ${300 - i * 3} 327 ${5 + i * 10} 480 ${127 + i * 4} S 664 ${157 - i * 6} 733 ${20 + i * 5}`}
    />
  </React.Fragment>
));

// One clipped illustration per surface. Never intercept the controls above it.
const CareSurface = memo(function CareSurface({ variant = 'today', radius = 22 }) {
  const { COLORS } = useAppTheme();
  const gradient = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const halo = variant + gradient + 'light';
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        { overflow: 'hidden', borderRadius: radius, backgroundColor: COLORS.navyPrimary },
      ]}
    >
      {isVisualDepthEnabled() && (
        <Svg width="100%" height="100%" viewBox="0 0 700 285" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={gradient} x1="0%" y1="0%" x2="100%" y2="70%">
              <Stop offset="0" stopColor={COLORS.waveStart} />
              <Stop offset="0.8" stopColor={COLORS.waveEnd} />
            </LinearGradient>
            <RadialGradient id={halo} cx="94%" cy="8%" rx="69%" ry="68%">
              <Stop offset="0" stopColor={COLORS.waveLight} />
              <Stop offset="1" stopColor={COLORS.waveLight} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="700" height="285" fill={`url(#${gradient})`} />
          <Rect width="700" height="285" fill={`url(#${halo})`} />
          {curves}
        </Svg>
      )}
    </View>
  );
});

export default CareSurface;
