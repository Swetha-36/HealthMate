import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../../constants/theme';
import { getDoctorInitials, resolveDoctorImageSource } from '../../utils/doctorMedia';

/**
 * Circular 3D doctor avatar with automatic fallback to clean initials
 * when no local/remote image is matched or if an image fails to load.
 */
export default function DoctorAvatar({
  doctorId,
  name,
  photoUrl,
  size = 48,
  fallbackColor = COLORS.primary,
  borderColor = COLORS.primaryLight,
  borderWidth = 1.5,
  style,
}) {
  const [failedKey, setFailedKey] = useState(null);
  const source = resolveDoctorImageSource({ doctorId, doctorName: name, photoUrl });
  const sourceKey = `${doctorId || ''}|${name || ''}|${String(photoUrl || '')}`;
  const loadFailed = failedKey === sourceKey;

  const showImage = Boolean(source) && !loadFailed;
  const radius = size / 2;
  const fontSize = Math.max(12, Math.round(size * 0.32));

  if (showImage) {
    return (
      <View
        style={[
          styles.frame,
          {
            width: size,
            height: size,
            borderRadius: radius,
            borderWidth,
            borderColor,
          },
          style,
        ]}
      >
        <Image
          source={source}
          style={[
            styles.image,
            {
              width: size - borderWidth * 2,
              height: size - borderWidth * 2,
              borderRadius: radius,
            },
          ]}
          resizeMode="cover"
          onError={() => setFailedKey(sourceKey)}
          accessibilityLabel={name ? `3D avatar of ${name}` : 'Doctor avatar'}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: fallbackColor,
        },
        style,
      ]}
      accessibilityLabel={name ? `Avatar for ${name}` : 'Doctor avatar'}
    >
      <Text style={[styles.initials, { fontSize }]}>{getDoctorInitials(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  image: {
    backgroundColor: COLORS.primarySoft,
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  initials: {
    fontWeight: '700',
    color: COLORS.textInverse,
  },
});
