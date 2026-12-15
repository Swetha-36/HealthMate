import React, { useRef, useState } from 'react';
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { COLORS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import Button from '../../components/common/Button';
import FeatureArt from '../../components/onboarding/FeatureArt';

const SLIDES = [
  {
    key: 'doctors',
    art: 'doctors',
    title: 'Find Doctors',
    subtitle: 'Search for care that matches your needs.',
    points: [
      'Discover doctors by specialization.',
      'View doctor profiles, experience, and ratings.',
      'Find suitable healthcare professionals.',
    ],
  },
  {
    key: 'appointments',
    art: 'appointments',
    title: 'Book Appointments',
    subtitle: 'Plan visits without the back and forth.',
    points: [
      'Book appointments easily.',
      'View upcoming appointments.',
      'Manage your appointments.',
    ],
  },
  {
    key: 'records',
    art: 'records',
    title: 'Medical Records',
    subtitle: 'Keep your health information in one place.',
    points: [
      'Keep medical information organized.',
      'View prescriptions and medical reports.',
      'Access your health history.',
    ],
  },
  {
    key: 'reminders',
    art: 'reminders',
    title: 'Health Reminders',
    subtitle: 'Stay on track between visits.',
    points: [
      'Medication reminders.',
      'Appointment reminders.',
      'Track basic health measurements.',
    ],
  },
];

const VIEWABILITY_CONFIG = { viewAreaCoveragePercentThreshold: 60 };

export default function FeaturesIntroScreen({ navigation }) {
  const { width, height } = useWindowDimensions();
  const listRef = useRef(null);
  const [index, setIndex] = useState(0);
  const artSize = height < 700 ? 180 : 230;
  const isLast = index === SLIDES.length - 1;

  const [onViewableItemsChanged] = useState(() => ({ viewableItems }) => {
    const next = viewableItems[0]?.index;
    if (typeof next === 'number') setIndex(next);
  });

  const viewabilityConfig = VIEWABILITY_CONFIG;

  const goToAuth = () => navigation.navigate('Login');

  const onNext = () => {
    if (isLast) {
      goToAuth();
      return;
    }
    listRef.current?.scrollToIndex({ index: index + 1, animated: true });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.brandRow}>
        <View style={styles.mark}>
          <Text style={styles.markText}>H</Text>
        </View>
        <Text style={styles.brand}>HealthMate</Text>
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(item) => item.key}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        getItemLayout={(_, itemIndex) => ({
          length: width,
          offset: width * itemIndex,
          index: itemIndex,
        })}
        renderItem={({ item }) => (
          <ScrollView
            style={{ width }}
            contentContainerStyle={styles.slide}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            <FeatureArt variant={item.art} size={artSize} />
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.subtitle}>{item.subtitle}</Text>
            <View style={styles.points}>
              {item.points.map((point) => (
                <View key={point} style={styles.pointRow}>
                  <View style={styles.check}>
                    <Check size={14} color={COLORS.secondaryDark} />
                  </View>
                  <Text style={styles.point}>{point}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        )}
      />

      <View style={styles.dots}>
        {SLIDES.map((slide, dotIndex) => (
          <View
            key={slide.key}
            style={[styles.dot, dotIndex === index && styles.dotActive]}
          />
        ))}
      </View>

      <View style={styles.footer}>
        <Button title="Skip" variant="ghost" onPress={goToAuth} style={styles.skip} />
        <Button
          title={isLast ? 'Get Started' : 'Next'}
          onPress={onNext}
          style={styles.next}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xxl,
    paddingTop: SPACING.sm,
  },
  mark: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  markText: {
    color: COLORS.textInverse,
    fontWeight: '800',
    fontSize: 16,
  },
  brand: {
    ...TYPOGRAPHY.h3,
    color: COLORS.primaryDark,
  },
  slide: {
    paddingHorizontal: SPACING.xxl,
    alignItems: 'center',
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
  },
  title: {
    ...TYPOGRAPHY.hero,
    textAlign: 'center',
    marginTop: SPACING.md,
  },
  subtitle: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    marginTop: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  points: {
    alignSelf: 'stretch',
    gap: SPACING.sm,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.secondaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
    marginTop: 1,
  },
  point: {
    ...TYPOGRAPHY.body,
    flex: 1,
    color: COLORS.textPrimary,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: SPACING.md,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    width: 22,
    backgroundColor: COLORS.primary,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  skip: {
    flex: 1,
  },
  next: {
    flex: 1.4,
  },
});
