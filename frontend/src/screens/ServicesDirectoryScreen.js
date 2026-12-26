import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Activity,
  Droplets,
  FileCheck2,
  MapPin,
  ShieldCheck,
  Star,
  Truck,
  Users,
} from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import SearchBar from '../components/common/SearchBar';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import CustomInput from '../components/common/CustomInput';
import { ICON_SIZES, RADIUS, SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import {
  healthcareServicesService,
  SERVICE_CATEGORIES,
} from '../services/healthcareServicesService';
import { locationService } from '../services/locationService';
import { useRegisterOverlayBlocker } from '../utils/launcherVisibility';

export default function ServicesDirectoryScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();

  const initialCategory = route?.params?.initialCategory || 'All';
  const [activeTab, setActiveTab] = useState('browse');
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [query, setQuery] = useState('');
  const [userCoords, setUserCoords] = useState(null);
  const [locationLabel, setLocationLabel] = useState('Using default city center');
  const [loading, setLoading] = useState(true);
  const [services, setServices] = useState([]);
  const [bookings, setBookings] = useState([]);

  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useRegisterOverlayBlocker(Boolean(reviewTarget), 'services_review_modal');

  const loadData = useCallback(async (cat, q, coords) => {
    const [svcList, bkgList] = await Promise.all([
      healthcareServicesService.listServices({
        category: cat,
        query: q,
        userCoordinates: coords,
      }),
      healthcareServicesService.listBookings(),
    ]);
    return { svcList, bkgList };
  }, []);

  useEffect(() => {
    let active = true;
    loadData(selectedCategory, query, userCoords)
      .then(({ svcList, bkgList }) => {
        if (!active) return;
        setServices(svcList);
        setBookings(bkgList);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCategory, query, userCoords, loadData]);

  const handleUseGps = async () => {
    const res = await locationService.getCurrentGpsLocation({ askPermission: true });
    if (res?.ok && res.location) {
      setUserCoords({
        latitude: res.location.latitude,
        longitude: res.location.longitude,
      });
      setLocationLabel(res.location.label || 'GPS Location Active');
    } else {
      Alert.alert(
        'Location Access',
        res?.error || 'Could not acquire GPS coordinates. Showing all available services.'
      );
    }
  };

  const handleBookOrNavigate = (service) => {
    const cat = (service.category || '').toLowerCase();
    if (cat.includes('blood availability')) {
      navigation.navigate('BloodSearch');
      return;
    }
    if (cat.includes('home caretaker') || cat.includes('elderly')) {
      navigation.navigate('CaretakerDirectory');
      return;
    }
    if (cat.includes('ambulance')) {
      navigation.navigate('AmbulanceBooking');
      return;
    }
    if (cat.includes('doctor')) {
      navigation.navigate('BookAppointment');
      return;
    }
    navigation.navigate('ServiceBooking', { service });
  };

  const handleCancelBooking = async (bookingId) => {
    Alert.alert('Cancel Service Booking', 'Are you sure you want to cancel this booking?', [
      { text: 'Keep Booking', style: 'cancel' },
      {
        text: 'Cancel Booking',
        style: 'destructive',
        onPress: async () => {
          await healthcareServicesService.cancelBooking(bookingId);
          const { bkgList } = await loadData(selectedCategory, query, userCoords);
          setBookings(bkgList);
        },
      },
    ]);
  };

  const handleSubmitReview = async () => {
    if (!reviewTarget) return;
    const numericRating = Math.min(5, Math.max(1, Number(reviewRating) || 5));
    setSubmittingReview(true);
    try {
      await healthcareServicesService.addReview(reviewTarget.id, {
        rating: numericRating,
        comment: reviewComment.trim(),
      });
      const { svcList } = await loadData(selectedCategory, query, userCoords);
      setServices(svcList);
      setReviewTarget(null);
      setReviewComment('');
      setReviewRating('5');
      Alert.alert('Thank You', 'Your review has been saved.');
    } catch (err) {
      Alert.alert('Review Failed', err?.message || 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const categoryOptions = ['All', ...SERVICE_CATEGORIES];

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="HEALTHCARE ECOSYSTEM"
        title="Medical Services"
        subtitle="Verified clinical, home care, diagnostics & support"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.quickHubRow}>
          <TouchableOpacity
            style={styles.quickTile}
            onPress={() => navigation.navigate('BloodSearch')}
            accessibilityRole="button"
          >
            <View style={[styles.quickIcon, { backgroundColor: COLORS.dangerBg }]}>
              <Droplets size={ICON_SIZES.md} color={COLORS.danger} />
            </View>
            <Text style={styles.quickTitle}>Find Blood</Text>
            <Text style={styles.quickSub}>Nearby Banks</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickTile}
            onPress={() => navigation.navigate('CaretakerDirectory')}
            accessibilityRole="button"
          >
            <View style={[styles.quickIcon, { backgroundColor: COLORS.primaryLight }]}>
              <Users size={ICON_SIZES.md} color={COLORS.primary} />
            </View>
            <Text style={styles.quickTitle}>Caretakers</Text>
            <Text style={styles.quickSub}>Home Support</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickTile}
            onPress={() => navigation.navigate('AmbulanceBooking')}
            accessibilityRole="button"
          >
            <View style={[styles.quickIcon, { backgroundColor: COLORS.warningBg }]}>
              <Truck size={ICON_SIZES.md} color={COLORS.warning} />
            </View>
            <Text style={styles.quickTitle}>Ambulance</Text>
            <Text style={styles.quickSub}>Scheduled / ICU</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'browse' && styles.tabBtnActive]}
            onPress={() => setActiveTab('browse')}
          >
            <Text style={[styles.tabText, activeTab === 'browse' && styles.tabTextActive]}>
              Browse Directory ({services.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'bookings' && styles.tabBtnActive]}
            onPress={() => setActiveTab('bookings')}
          >
            <Text style={[styles.tabText, activeTab === 'bookings' && styles.tabTextActive]}>
              My Bookings ({bookings.length})
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'browse' ? (
          <>
            <SearchBar
              value={query}
              onChangeText={setQuery}
              placeholder="Search IV therapy, physio, lab tests, nurse..."
              style={styles.searchBar}
            />

            <View style={styles.locationBar}>
              <View style={styles.locationTextRow}>
                <MapPin size={15} color={COLORS.primary} />
                <Text style={styles.locationText}>{locationLabel}</Text>
              </View>
              <SecondaryButton
                title="Use GPS"
                size="sm"
                variant="soft"
                onPress={handleUseGps}
              />
            </View>

            <ChipSelector
              label="Categories (14 Specialties)"
              horizontal
              options={categoryOptions}
              selectedValue={selectedCategory}
              onSelect={setSelectedCategory}
            />

            {loading ? (
              <ActivityIndicator size="large" color={COLORS.primary} style={styles.loader} />
            ) : services.length === 0 ? (
              <EmptyState
                icon={<Activity size={24} color={COLORS.primary} />}
                title="No matching services"
                message="Try clearing your search or selecting 'All' categories, or open specialized Blood, Caretaker, or Ambulance workflows above."
                actionTitle="Show All Services"
                onAction={() => {
                  setSelectedCategory('All');
                  setQuery('');
                }}
              />
            ) : (
              services.map((srv) => (
                <Card key={srv.id} style={styles.serviceCard}>
                  <View style={styles.cardTopRow}>
                    <StatusBadge label={srv.category} tone="mint" />
                    <StatusBadge
                      label={srv.provider?.verificationStatus || 'Verified'}
                      tone={srv.provider?.verificationStatus === 'Verified' ? 'success' : 'warning'}
                      showDot
                    />
                  </View>

                  <Text style={TYPOGRAPHY.h2}>{srv.name}</Text>
                  <Text style={styles.providerLine}>
                    {srv.provider?.displayName || 'Certified Provider'} ·{' '}
                    {srv.provider?.organizationName || ''}
                  </Text>
                  <Text style={styles.description}>{srv.description}</Text>

                  <View style={styles.metaRow}>
                    <View style={styles.metaPill}>
                      <Star size={14} color={COLORS.warning} />
                      <Text style={styles.metaText}>
                        {srv.rating || 4.8} ({srv.reviewCount || 0})
                      </Text>
                    </View>
                    {srv.provider?.distanceKm != null ? (
                      <View style={styles.metaPill}>
                        <MapPin size={14} color={COLORS.primary} />
                        <Text style={styles.metaText}>{srv.provider.distanceKm} km away</Text>
                      </View>
                    ) : null}
                    {srv.requiresPrescription ? (
                      <View style={styles.metaPill}>
                        <FileCheck2 size={14} color={COLORS.info} />
                        <Text style={styles.metaText}>Prescription Required</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.footerRow}>
                    <View>
                      <Text style={TYPOGRAPHY.caption}>Service Fee</Text>
                      <Text style={styles.priceText}>
                        ₹{srv.price}{' '}
                        <Text style={TYPOGRAPHY.caption}>/ {srv.pricingUnit || 'session'}</Text>
                      </Text>
                    </View>
                    <View style={styles.actionBtns}>
                      <SecondaryButton
                        title="Review"
                        size="sm"
                        variant="outline"
                        onPress={() => setReviewTarget(srv)}
                      />
                      <PrimaryButton
                        title="Book"
                        size="sm"
                        onPress={() => handleBookOrNavigate(srv)}
                      />
                    </View>
                  </View>
                </Card>
              ))
            )}
          </>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck size={24} color={COLORS.primary} />}
            title="No service bookings yet"
            message="Book IV therapy, home nursing, physiotherapy, diagnostic lab sample collection, or pharmacy delivery from the directory."
            actionTitle="Browse Services"
            onAction={() => setActiveTab('browse')}
          />
        ) : (
          bookings.map((b) => (
            <Card key={b.id} style={styles.serviceCard}>
              <View style={styles.cardTopRow}>
                <Text style={TYPOGRAPHY.overline}>{b.bookingCode}</Text>
                <StatusBadge label={b.status || 'Requested'} showDot />
              </View>
              <Text style={TYPOGRAPHY.h3}>{b.serviceName}</Text>
              <Text style={styles.providerLine}>
                Patient: {b.patientName} · Provider: {b.providerName}
              </Text>
              <Text style={TYPOGRAPHY.body}>
                Schedule: {b.scheduledDate} at {b.scheduledTime} ({b.durationLabel})
              </Text>
              {b.serviceAddress ? (
                <Text style={TYPOGRAPHY.caption}>Address: {b.serviceAddress}</Text>
              ) : null}
              {b.prescriptionReference ? (
                <Text style={TYPOGRAPHY.caption}>Rx Ref: {b.prescriptionReference}</Text>
              ) : null}
              <View style={styles.footerRow}>
                <Text style={styles.priceText}>
                  ₹{b.amount} · {b.paymentStatus}
                </Text>
                {b.status === 'Requested' || b.status === 'Confirmed' ? (
                  <SecondaryButton
                    title="Cancel"
                    size="sm"
                    variant="outlineDanger"
                    onPress={() => handleCancelBooking(b.id)}
                  />
                ) : null}
              </View>
            </Card>
          ))
        )}
      </ScrollView>

      <Modal visible={Boolean(reviewTarget)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard}>
            <Text style={TYPOGRAPHY.h2}>Rate Service</Text>
            <Text style={styles.providerLine}>{reviewTarget?.name}</Text>
            <ChipSelector
              label="Rating (1 to 5)"
              options={['5', '4', '3', '2', '1']}
              selectedValue={reviewRating}
              onSelect={setReviewRating}
            />
            <CustomInput
              label="Feedback Comment"
              placeholder="Share your experience with the provider"
              value={reviewComment}
              onChangeText={setReviewComment}
              multiline
            />
            <View style={styles.actionBtns}>
              <SecondaryButton
                title="Cancel"
                variant="outline"
                onPress={() => setReviewTarget(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Submit Review"
                loading={submittingReview}
                onPress={handleSubmitReview}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1 },
    scrollContent: { padding: SPACING.lg, paddingBottom: 40 },
    quickHubRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginBottom: SPACING.lg,
    },
    quickTile: {
      flex: 1,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      alignItems: 'center',
    },
    quickIcon: {
      width: 40,
      height: 40,
      borderRadius: RADIUS.full,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 6,
    },
    quickTitle: { ...TYPOGRAPHY.bodyMedium, textAlign: 'center' },
    quickSub: { ...TYPOGRAPHY.caption, textAlign: 'center' },
    tabRow: {
      flexDirection: 'row',
      backgroundColor: COLORS.surfaceMuted,
      borderRadius: RADIUS.md,
      padding: 4,
      marginBottom: SPACING.md,
    },
    tabBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: RADIUS.sm,
      alignItems: 'center',
    },
    tabBtnActive: { backgroundColor: COLORS.surface },
    tabText: { ...TYPOGRAPHY.bodyMedium, color: COLORS.textMuted },
    tabTextActive: { color: COLORS.primary },
    searchBar: { marginBottom: SPACING.sm },
    locationBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.md,
    },
    locationTextRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    locationText: { ...TYPOGRAPHY.caption },
    loader: { marginVertical: 40 },
    serviceCard: { marginBottom: SPACING.md, gap: 6 },
    cardTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 4,
    },
    providerLine: { ...TYPOGRAPHY.bodyMedium, color: COLORS.primary, marginBottom: 4 },
    description: { ...TYPOGRAPHY.body, marginBottom: 6 },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
    metaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.surfaceSubtle,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: RADIUS.sm,
    },
    metaText: { ...TYPOGRAPHY.caption },
    footerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      paddingTop: SPACING.sm,
      marginTop: 4,
    },
    priceText: { ...TYPOGRAPHY.h3, color: COLORS.textPrimary },
    actionBtns: { flexDirection: 'row', gap: 8 },
    modalOverlay: {
      flex: 1,
      backgroundColor: COLORS.overlayNavy,
      justifyContent: 'center',
      padding: SPACING.lg,
    },
    modalCard: { gap: SPACING.sm },
  })
);
