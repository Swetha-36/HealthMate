import { useAppData } from '../hooks/useAppData';
import { isRemoteEnabled } from '../services/apiClient';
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
  Briefcase,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Star,
  UserCheck,
  Users,
} from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import SearchBar from '../components/common/SearchBar';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import {
  CARETAKER_CATEGORIES,
  caretakerService,
} from '../services/caretakerService';
import { locationService } from '../services/locationService';
import { useRegisterOverlayBlocker } from '../utils/launcherVisibility';

export default function CaretakerDirectoryScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { session } = useAppData();

  const [activeTab, setActiveTab] = useState('directory');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [userCoords, setUserCoords] = useState(null);
  const [locationLabel, setLocationLabel] = useState('All Service Areas');
  const [loading, setLoading] = useState(true);
  const [caretakers, setCaretakers] = useState([]);
  const [bookings, setBookings] = useState([]);

  const [feedbackTarget, setFeedbackTarget] = useState(null);
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  useRegisterOverlayBlocker(Boolean(feedbackTarget), 'caretaker_feedback_modal');

  const loadData = useCallback(async (cat, q, coords) => {
    const [ctList, bkgList] = await Promise.all([
      caretakerService.searchCaretakers({
        category: cat,
        query: q,
        userCoordinates: coords,
      }),
      caretakerService.listBookings(),
    ]);
    return { ctList, bkgList };
  }, []);

  useEffect(() => {
    let active = true;
    loadData(selectedCategory, query, userCoords)
      .then(({ ctList, bkgList }) => {
        if (!active) return;
        setCaretakers(ctList);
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
      setLocationLabel(res.location.label || 'GPS Active');
    } else {
      Alert.alert('Location Access', res?.error || 'Could not detect GPS location.');
    }
  };

  const handleCancelBooking = async (bookingId) => {
    await caretakerService.performBookingAction(bookingId, 'cancel');
    const { bkgList } = await loadData(selectedCategory, query, userCoords);
    setBookings(bkgList);
  };

  const handleSubmitFeedback = async () => {
    if (!feedbackTarget) return;
    setSubmittingFeedback(true);
    try {
      await caretakerService.submitFeedback(feedbackTarget.id, {
        rating: Number(rating || 5),
        comment: comment.trim(),
      });
      const { bkgList } = await loadData(selectedCategory, query, userCoords);
      setBookings(bkgList);
      setFeedbackTarget(null);
      setComment('');
      Alert.alert('Feedback Submitted', 'Thank you for reviewing your home caretaker.');
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not submit feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="HOME CARE & ASSISTANCE"
        title="Home Caretakers"
        subtitle="Background-verified attendants for family & elderly support"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.portalStrip}>
          {session?.isDemo && !isRemoteEnabled() && <SecondaryButton
            title="Open Caretaker Dashboard"
            size="sm"
            variant="soft"
            icon={<Briefcase size={15} color={COLORS.primary} />}
            onPress={() => navigation.navigate('CaretakerDashboard')}
            style={{ flex: 1 }}
          />}
          <SecondaryButton
            title="Home Nursing (Clinical)"
            size="sm"
            variant="outline"
            onPress={() =>
              navigation.navigate('ServicesDirectory', { initialCategory: 'Home Nursing' })
            }
            style={{ flex: 1 }}
          />
        </View>

        <View style={styles.scopeNotice}>
          <ShieldCheck size={16} color={COLORS.info} />
          <Text style={styles.scopeText}>
            Non-clinical assistance: Caretakers support daily living, mobility & companionship. IV therapy, injections & clinical nursing require a licensed nurse.
          </Text>
        </View>

        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'directory' && styles.tabBtnActive]}
            onPress={() => setActiveTab('directory')}
          >
            <Text style={[styles.tabText, activeTab === 'directory' && styles.tabTextActive]}>
              Caretakers ({caretakers.length})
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

        {activeTab === 'directory' ? (
          <>
            <SearchBar
              value={query}
              onChangeText={setQuery}
              placeholder="Search name, skill, language or service area..."
              style={{ marginBottom: SPACING.sm }}
            />

            <View style={styles.locationRow}>
              <View style={styles.locWrap}>
                <MapPin size={15} color={COLORS.primary} />
                <Text style={TYPOGRAPHY.caption}>{locationLabel}</Text>
              </View>
              <SecondaryButton title="Use GPS" size="sm" variant="soft" onPress={handleUseGps} />
            </View>

            <ChipSelector
              label="Caretaker Category (10 Options)"
              horizontal
              options={CARETAKER_CATEGORIES}
              selectedValue={selectedCategory}
              onSelect={setSelectedCategory}
            />

            {loading ? (
              <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
            ) : caretakers.length === 0 ? (
              <EmptyState
                icon={<Users size={24} color={COLORS.primary} />}
                title="No caretakers match your filter"
                message="Try selecting 'All' categories or clearing the search box."
                actionTitle="Reset Filters"
                onAction={() => {
                  setSelectedCategory('All');
                  setQuery('');
                }}
              />
            ) : (
              caretakers.map((ct) => (
                <Card key={ct.id} style={styles.ctCard}>
                  <View style={styles.headerRow}>
                    <StatusBadge
                      label={ct.available ? 'Available Now' : 'Busy / On Shift'}
                      tone={ct.available ? 'success' : 'warning'}
                      showDot
                    />
                    <View style={styles.badgePair}>
                      {ct.identityVerified ? (
                        <StatusBadge label="ID Verified" tone="mint" />
                      ) : null}
                      {ct.backgroundVerified ? (
                        <StatusBadge label="BG Checked" tone="sage" />
                      ) : null}
                    </View>
                  </View>

                  <Text style={TYPOGRAPHY.h2}>{ct.fullName}</Text>
                  <Text style={styles.qualText}>{ct.qualifications}</Text>
                  <Text style={TYPOGRAPHY.caption}>
                    {ct.experienceYears} yrs exp · Area: {ct.serviceArea} · Languages:{' '}
                    {(ct.languages || []).join(', ')}
                  </Text>

                  <View style={styles.metaRow}>
                    <View style={styles.metaPill}>
                      <Star size={14} color={COLORS.warning} />
                      <Text style={TYPOGRAPHY.caption}>
                        {ct.rating || 4.8} ({ct.reviewCount || 0})
                      </Text>
                    </View>
                    {ct.distanceKm != null ? (
                      <View style={styles.metaPill}>
                        <MapPin size={14} color={COLORS.primary} />
                        <Text style={TYPOGRAPHY.caption}>{ct.distanceKm} km</Text>
                      </View>
                    ) : null}
                    <View style={styles.metaPill}>
                      <UserCheck size={14} color={COLORS.info} />
                      <Text style={TYPOGRAPHY.caption}>Non-Clinical Care</Text>
                    </View>
                  </View>

                  <View style={styles.pricingStrip}>
                    <Text style={styles.rateText}>Hr: ₹{ct.pricing?.hourly || 350}</Text>
                    <Text style={styles.rateText}>Day: ₹{ct.pricing?.daily || 1700}</Text>
                    <Text style={styles.rateText}>Night: ₹{ct.pricing?.nightShift || 1500}</Text>
                    <Text style={styles.rateText}>Mo: ₹{ct.pricing?.monthly || 32000}</Text>
                  </View>

                  <PrimaryButton
                    title="Select & Book Caretaker"
                    onPress={() => navigation.navigate('CaretakerBooking', { caretaker: ct })}
                  />
                </Card>
              ))
            )}
          </>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 size={24} color={COLORS.primary} />}
            title="No caretaker bookings yet"
            message="Book an elderly, post-surgery, night-shift, or full-time caretaker for yourself or a family member."
            actionTitle="Browse Caretakers"
            onAction={() => setActiveTab('directory')}
          />
        ) : (
          bookings.map((b) => (
            <Card key={b.id} style={styles.ctCard}>
              <View style={styles.headerRow}>
                <Text style={TYPOGRAPHY.overline}>{b.bookingCode}</Text>
                <StatusBadge label={b.status} showDot />
              </View>
              <Text style={TYPOGRAPHY.h3}>{b.caretakerName}</Text>
              <Text style={TYPOGRAPHY.body}>
                Patient: {b.patientName} · {b.category} ({b.arrangement})
              </Text>
              <Text style={TYPOGRAPHY.caption}>
                Date: {b.bookingDate} at {b.startTime} · Duration: {b.durationLabel}
              </Text>
              {b.checkedInAt ? (
                <Text style={TYPOGRAPHY.caption}>
                  Checked In: {new Date(b.checkedInAt).toLocaleTimeString()}
                  {b.checkedOutAt
                    ? ` · Checked Out: ${new Date(b.checkedOutAt).toLocaleTimeString()}`
                    : ''}
                </Text>
              ) : null}
              <View style={styles.footerRow}>
                <Text style={TYPOGRAPHY.h3}>₹{b.price}</Text>
                <View style={styles.badgePair}>
                  {b.status === 'Requested' || b.status === 'Accepted' ? (
                    <SecondaryButton
                      title="Cancel"
                      size="sm"
                      variant="outlineDanger"
                      onPress={() => handleCancelBooking(b.id)}
                    />
                  ) : null}
                  {b.status === 'Completed' && !b.feedbackRating ? (
                    <PrimaryButton
                      title="Rate Caretaker"
                      size="sm"
                      onPress={() => setFeedbackTarget(b)}
                    />
                  ) : null}
                </View>
              </View>
            </Card>
          ))
        )}
      </ScrollView>

      <Modal visible={Boolean(feedbackTarget)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard}>
            <Text style={TYPOGRAPHY.h2}>Caretaker Feedback</Text>
            <Text style={TYPOGRAPHY.caption}>{feedbackTarget?.caretakerName}</Text>
            <ChipSelector
              label="Rating"
              options={['5', '4', '3', '2', '1']}
              selectedValue={rating}
              onSelect={setRating}
            />
            <CustomInput
              label="Review Comment"
              value={comment}
              onChangeText={setComment}
              placeholder="Punctuality, care quality, communication..."
              multiline
            />
            <View style={styles.badgePair}>
              <SecondaryButton
                title="Cancel"
                onPress={() => setFeedbackTarget(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Submit Feedback"
                loading={submittingFeedback}
                onPress={handleSubmitFeedback}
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
    content: { padding: SPACING.lg, paddingBottom: 40, gap: SPACING.md },
    portalStrip: { flexDirection: 'row', gap: SPACING.sm },
    scopeNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.infoBg,
      padding: SPACING.md,
      borderRadius: RADIUS.md,
    },
    scopeText: { ...TYPOGRAPHY.caption, color: COLORS.infoText, flex: 1 },
    tabRow: {
      flexDirection: 'row',
      backgroundColor: COLORS.surfaceMuted,
      borderRadius: RADIUS.md,
      padding: 4,
    },
    tabBtn: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.sm, alignItems: 'center' },
    tabBtnActive: { backgroundColor: COLORS.surface },
    tabText: { ...TYPOGRAPHY.bodyMedium, color: COLORS.textMuted },
    tabTextActive: { color: COLORS.primary },
    locationRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    locWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    ctCard: { gap: 8 },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
    badgePair: { flexDirection: 'row', gap: 6 },
    qualText: { ...TYPOGRAPHY.bodyMedium, color: COLORS.primary },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    metaPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.surfaceSubtle,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: RADIUS.sm,
    },
    pricingStrip: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      backgroundColor: COLORS.primarySoft,
      padding: SPACING.sm,
      borderRadius: RADIUS.sm,
    },
    rateText: { ...TYPOGRAPHY.caption, fontWeight: '700', color: COLORS.primaryDark },
    footerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      paddingTop: SPACING.sm,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: COLORS.overlayNavy,
      justifyContent: 'center',
      padding: SPACING.lg,
    },
    modalCard: { gap: SPACING.sm },
  })
);
