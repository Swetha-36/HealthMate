import {Entry} from '../../features/lifeline/Blood';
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

export default function EmergencyServicesScreen({ navigation }) {
  const styles = useStyles();
  const items = SERVICE_PAGE_ITEMS[SERVICE_ROUTE_NAMES.EMERGENCY_SERVICES] || [];

  const handlePressItem = (item) => {
    if (item.availability === SERVICE_AVAILABILITY.COMING_SOON) {
      Alert.alert(item.title, item.detail || 'This service is not connected yet.');
      return;
    }
    navigateToServiceDestination(navigation, item);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Emergency"
        subtitle="Immediate access to urgent care"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.inner}>
          <Entry navigation={navigation} />
          <ServiceHeroCard
            eyebrow="Emergency Access"
            title="Urgent help, right away"
            subtitle="Open your Medical ID, emergency contacts, SOS screen, or nearby emergency hospitals without extra steps."
            actionLabel="Open Medical ID"
            onActionPress={() =>
              navigateToServiceDestination(navigation, {
                targetType: 'stack',
                route: 'EmergencyCard',
              })
            }
            illustration="emergency"
            tone="emergency"
          />

          <Text style={styles.sectionTitle}>Emergency Options</Text>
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
