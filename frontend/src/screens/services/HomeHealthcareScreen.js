import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Info } from 'lucide-react-native';
import {
  SERVICE_AVAILABILITY,
  SERVICE_PAGE_ITEMS,
  SERVICE_ROUTE_NAMES,
} from '../../constants/servicesConfig';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { navigateToServiceDestination } from '../../navigation/serviceRoutes';
import AppHeader from '../../components/common/AppHeader';
import ServiceHeroCard from '../../components/services/ServiceHeroCard';
import ServiceActionCard from '../../components/services/ServiceActionCard';

export default function HomeHealthcareScreen({ navigation }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const items = SERVICE_PAGE_ITEMS[SERVICE_ROUTE_NAMES.HOME_HEALTHCARE] || [];

  const handlePressItem = (item) => {
    if (item.availability === SERVICE_AVAILABILITY.COMING_SOON) {
      Alert.alert(item.title, item.detail || 'This service is coming soon.');
      return;
    }
    navigateToServiceDestination(navigation, item);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Home Healthcare"
        subtitle="Nurses, physio & equipment"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.inner}>
          <ServiceHeroCard
            eyebrow="Home Healthcare"
            title="Care at home"
            subtitle="Support for daily recovery, nursing visits, physiotherapy, and equipment."
            actionLabel="Find a caregiver"
            onActionPress={() =>
              Alert.alert(
                'Caregiver Directory Coming Soon',
                'Verified caregiver discovery and home care bookings are not connected yet. No availability or bookings are simulated.',
              )
            }
            illustration="home-healthcare"
          />

          <View style={styles.notice}>
            <Info size={16} color={COLORS.infoText} />
            <Text style={styles.noticeText}>
              Home care booking services are awaiting partner integration. No live
              availability or bookings are shown.
            </Text>
          </View>

          <Text style={styles.sectionTitle}>Home Care Services</Text>
          <View style={styles.list}>
            {items.map((item) => (
              <ServiceActionCard
                key={item.id}
                item={item}
                onPress={() => handlePressItem(item)}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    scroll: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    content: {
      padding: SPACING.lg,
      paddingBottom: SPACING.xxxl,
    },
    inner: {
      width: '100%',
      maxWidth: 760,
      alignSelf: 'center',
    },
    notice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      backgroundColor: COLORS.infoBg,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.border,
      padding: SPACING.md,
      marginBottom: SPACING.lg,
    },
    noticeText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 18,
      color: COLORS.infoText,
    },
    sectionTitle: {
      ...TYPOGRAPHY.overline,
      marginBottom: SPACING.sm,
      marginLeft: 4,
    },
    list: {
      gap: SPACING.sm + 2,
    },
  }),
);
