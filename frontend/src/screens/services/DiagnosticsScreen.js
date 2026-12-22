import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  SERVICE_AVAILABILITY,
  SERVICE_PAGE_ITEMS,
  SERVICE_ROUTE_NAMES,
} from '../../constants/servicesConfig';
import { SPACING, createThemedStyles } from '../../constants/theme';
import { navigateToServiceDestination } from '../../navigation/serviceRoutes';
import AppHeader from '../../components/common/AppHeader';
import ServiceHeroCard from '../../components/services/ServiceHeroCard';
import ServiceActionCard from '../../components/services/ServiceActionCard';

export default function DiagnosticsScreen({ navigation }) {
  const styles = useStyles();
  const items = SERVICE_PAGE_ITEMS[SERVICE_ROUTE_NAMES.DIAGNOSTICS] || [];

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
        title="Diagnostics"
        subtitle="Lab tests, scans & reports"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.inner}>
          <ServiceHeroCard
            eyebrow="Diagnostics"
            title="Diagnostics made simple"
            subtitle="Review your saved reports in Health Records. Online test booking is coming soon."
            actionLabel="My reports"
            onActionPress={() =>
              navigateToServiceDestination(navigation, {
                targetType: 'tab',
                route: 'HealthRecords',
              })
            }
            illustration="diagnostics"
          />

          <Text style={styles.sectionTitle}>Tests & Reports</Text>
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
