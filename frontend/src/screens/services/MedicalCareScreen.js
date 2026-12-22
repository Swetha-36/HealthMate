import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  SERVICE_PAGE_ITEMS,
  SERVICE_ROUTE_NAMES,
} from '../../constants/servicesConfig';
import { SPACING, createThemedStyles } from '../../constants/theme';
import { navigateToServiceDestination } from '../../navigation/serviceRoutes';
import AppHeader from '../../components/common/AppHeader';
import ServiceHeroCard from '../../components/services/ServiceHeroCard';
import ServiceActionCard from '../../components/services/ServiceActionCard';

export default function MedicalCareScreen({ navigation }) {
  const styles = useStyles();
  const items = SERVICE_PAGE_ITEMS[SERVICE_ROUTE_NAMES.MEDICAL_CARE] || [];

  const handleOpen = (item) => {
    navigateToServiceDestination(navigation, item);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Medical Care"
        subtitle="Doctors, hospitals & consultations"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.inner}>
          <ServiceHeroCard
            eyebrow="Medical Care"
            title="Your health, in expert hands."
            subtitle="Find specialists, visit nearby hospitals, or manage upcoming appointments."
            actionLabel="Find a doctor"
            onActionPress={() =>
              navigateToServiceDestination(navigation, {
                targetType: 'tab',
                route: 'Appointments',
                params: { initialSection: 'discover' },
              })
            }
            illustration="medical-care"
          />

          <Text style={styles.sectionTitle}>Care Options</Text>
          <View style={styles.list}>
            {items.map((item) => (
              <ServiceActionCard
                key={item.id}
                item={item}
                onPress={() => handleOpen(item)}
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
