import { FocusBanner, focusedRows } from '../../components/medmini/VoiceTools';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import {
  AlertTriangle,
  Check,
  FileText,
  Minus,
  Package,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Upload,
  X,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { translate } from '../../constants/i18n';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { useToast } from '../../contexts/ToastContext';
import { isRemoteEnabled } from '../../services/apiClient';
import AppHeader from '../../components/common/AppHeader';
import ConfirmationDialog from '../../components/common/ConfirmationDialog';
import EmptyState from '../../components/common/EmptyState';
import PrimaryButton from '../../components/common/PrimaryButton';
import {
  computeCartTotals,
  estimateMedicinePricing,
  formatInr,
  FREE_DELIVERY_THRESHOLD_INR,
  PARTNER_PHARMACIES,
  QUICK_ADD_MEDICINES,
} from '../../features/pharmacy/pharmacyCatalog';
import { isActiveOrder, pharmacyService } from '../../features/pharmacy/pharmacyService';
import RefillSuggestionCard from '../../features/pharmacy/components/RefillSuggestionCard';
import PharmacyPartnerCard from '../../features/pharmacy/components/PharmacyPartnerCard';
import OrderTimelineTracker from '../../features/pharmacy/components/OrderTimelineTracker';

const TABS = [
  { key: 'refills', label: 'Refills & Order' },
  { key: 'active', label: 'Active Orders' },
  { key: 'history', label: 'Past & Recurring' },
];

const PAYMENT_METHODS = [
  { key: 'upi', label: 'UPI' },
  { key: 'cod', label: 'Cash on Delivery' },
  { key: 'card_on_delivery', label: 'Card on Delivery' },
];

function makeCartItemFromMed(med) {
  const est = estimateMedicinePricing(med.name || med.medicineName);
  return {
    key: med.id || med.medicineId || `name_${String(med.name || med.medicineName).toLowerCase()}`,
    medicineId: med.id || med.medicineId || null,
    medicineName: med.name || med.medicineName,
    dosage: med.dosage || '',
    rxRequired: med.rxRequired !== undefined ? Boolean(med.rxRequired) : est.rxRequired,
    packQuantity: 1,
    unitsPerPack: med.suggestedUnitsPerPack || est.unitsPerPack || 15,
    unitPriceInr: med.suggestedUnitPriceInr || est.unitPriceInr,
  };
}

export default function PharmacyScreen({ navigation, route }) {
  const focusId = route?.params?.focusId;
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const { showToast } = useToast();
  const {
    profile,
    preferences,
    medicines,
    documents,
    familySnapshot,
    pharmacyOrders,
    refreshAll,
    refreshPharmacyOrders,
  } = useAppData();
  const remoteMode = isRemoteEnabled();
  const lang = preferences?.language || 'en';

  const params = route?.params || {};
  const [lastParams, setLastParams] = useState(route?.params);
  const [activeTab, setActiveTab] = useState(
    params.initialTab && TABS.some((t) => t.key === params.initialTab)
      ? params.initialTab
      : 'refills'
  );
  // A spoken shortcut can switch sections without remounting this screen or losing drafts.
  if (lastParams !== route?.params) {
    setLastParams(route?.params);
    if (TABS.some(tab => tab.key === params.initialTab)) setActiveTab(params.initialTab);
  }
  const recipients = useMemo(() => {
    const selfOption = {
      key: 'self',
      patientScope: 'self',
      familyMemberId: null,
      label: 'For Me',
      name: profile?.fullName || 'Patient',
      phone: profile?.phone || '+91 98480 00101',
      city: 'Hyderabad',
      address: profile?.address || 'Plot 42, Jubilee Hills, Road No. 36, Hyderabad',
    };
    const fam = (familySnapshot?.members || [])
      .filter((m) => m && m.patientId !== 'patient_primary')
      .map((m) => ({
        key: m.id,
        patientScope: 'family_member',
        familyMemberId: m.id,
        label: m.relationship || m.profile?.fullName?.split(/\s+/)[0] || 'Family',
        name: m.profile?.fullName || m.relationship || 'Family Member',
        phone: m.profile?.phone || profile?.phone || '+91 98480 00202',
        city: m.profile?.city || 'Hyderabad',
        address: m.profile?.address || profile?.address || 'Banjara Hills, Hyderabad',
      }));
    return [selfOption, ...fam];
  }, [familySnapshot, profile]);

  const initialRecipient = useMemo(() => {
    if (params.recipientFamilyMemberId) {
      return recipients.find((r) => r.familyMemberId === params.recipientFamilyMemberId) || recipients[0];
    }
    return recipients[0];
  }, [params.recipientFamilyMemberId, recipients]);

  const [selectedRecipientKey, setSelectedRecipientKey] = useState(initialRecipient?.key || 'self');
  const currentRecipient =
    recipients.find((r) => r.key === selectedRecipientKey) || recipients[0];

  const [deliveryCity, setDeliveryCity] = useState(currentRecipient?.city || 'Hyderabad');
  const [deliveryAddress, setDeliveryAddress] = useState(currentRecipient?.address || '');
  const [recipientPhone, setRecipientPhone] = useState(currentRecipient?.phone || '');
  const [searchQuery, setSearchQuery] = useState('');

  const [cartItems, setCartItems] = useState(() => {
    if (params.preloadMedicine) {
      return [makeCartItemFromMed(params.preloadMedicine)];
    }
    if (params.preloadMedicineId) {
      const found = (medicines || []).find((m) => m.id === params.preloadMedicineId);
      if (found) return [makeCartItemFromMed(found)];
    }
    return [];
  });
  const [isRecurring, setIsRecurring] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [rxRecordId, setRxRecordId] = useState(null);
  const [rxAttachmentUri, setRxAttachmentUri] = useState(null);
  const [rxAttachmentName, setRxAttachmentName] = useState('');
  const [pharmacistCallback, setPharmacistCallback] = useState(false);
  const [showRxPicker, setShowRxPicker] = useState(false);

  const [suggestionsData, setSuggestionsData] = useState({ totalLowStock: 0, criticalCount: 0, items: [] });
  const [partners, setPartners] = useState(remoteMode ? [] : PARTNER_PHARMACIES);
  const [selectedPartnerId, setSelectedPartnerId] = useState(remoteMode ? '' : PARTNER_PHARMACIES[0].id);
  const [partnerLoadError, setPartnerLoadError] = useState(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);
  const [receiptTarget, setReceiptTarget] = useState(null);
  const [receiptUnitsText, setReceiptUnitsText] = useState('');
  const [submittingReceipt, setSubmittingReceipt] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [advancingId, setAdvancingId] = useState(null);
  const [cancelOrderTarget, setCancelOrderTarget] = useState(null);
  const [invoiceOrder, setInvoiceOrder] = useState(null);

  const cartItemNamesKey = useMemo(
    () => cartItems.map((i) => i.medicineName).sort().join(','),
    [cartItems]
  );

  // Sync refill suggestions & nearby licensed partners (never silently fall back in REMOTE mode).
  useEffect(() => {
    let active = true;
    async function load() {
      setPartnerLoadError(null);
      try {
        const [sugg, list] = await Promise.all([
          pharmacyService.getRefillSuggestions(medicines, familySnapshot),
          pharmacyService.getPartnerPharmacies({
            city: deliveryCity,
            itemNames: cartItemNamesKey ? cartItemNamesKey.split(',') : [],
          }),
        ]);
        if (!active) return;
        if (sugg) setSuggestionsData(sugg);
        if (Array.isArray(list)) {
          setPartners(list);
          if (list.length > 0 && !list.some((p) => p.id === selectedPartnerId)) {
            setSelectedPartnerId(list[0].id);
          }
        }
      } catch (err) {
        if (!active) return;
        if (remoteMode) setPartners([]);
        setPartnerLoadError(err?.message || translate(lang, 'workflow.offlineBanner'));
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [cartItemNamesKey, deliveryCity, familySnapshot, lang, medicines, remoteMode, selectedPartnerId]);

  // Apply deep-link preloadAllLowStock once suggestions arrive
  const [autoPreloaded, setAutoPreloaded] = useState(false);
  useEffect(() => {
    if (!params.preloadAllLowStock || autoPreloaded) return;
    if (!suggestionsData.items || suggestionsData.items.length === 0) return;
    const timer = setTimeout(() => {
      setCartItems((prev) => {
        const existingKeys = new Set(prev.map((i) => i.key));
        const additions = suggestionsData.items
          .map(makeCartItemFromMed)
          .filter((item) => !existingKeys.has(item.key));
        return [...prev, ...additions];
      });
      setAutoPreloaded(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [autoPreloaded, params.preloadAllLowStock, suggestionsData.items]);

  const handleSelectRecipient = (rec) => {
    setSelectedRecipientKey(rec.key);
    setDeliveryCity(rec.city || 'Hyderabad');
    setDeliveryAddress(rec.address || '');
    setRecipientPhone(rec.phone || '');
  };

  const addItemToCart = (entry) => {
    const item = makeCartItemFromMed(entry);
    setCartItems((prev) => {
      const idx = prev.findIndex((x) => x.key === item.key);
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? { ...x, packQuantity: x.packQuantity + 1 } : x));
      }
      return [...prev, item];
    });
    showToast({ type: 'success', title: 'Added to refill cart', message: item.medicineName });
  };

  const handleAddAllLowStock = () => {
    if (!suggestionsData.items?.length) return;
    setCartItems((prev) => {
      const keys = new Set(prev.map((x) => x.key));
      const extras = suggestionsData.items
        .map(makeCartItemFromMed)
        .filter((x) => !keys.has(x.key));
      return [...prev, ...extras];
    });
    showToast({
      type: 'success',
      title: 'Low-stock items added',
      message: `${suggestionsData.items.length} refill item(s) ready to review.`,
    });
  };

  const updatePackQty = (key, delta) => {
    setCartItems((prev) =>
      prev
        .map((it) => (it.key === key ? { ...it, packQuantity: it.packQuantity + delta } : it))
        .filter((it) => it.packQuantity > 0)
    );
  };

  const removeFromCart = (key) => {
    setCartItems((prev) => prev.filter((it) => it.key !== key));
  };

  const selectedPartner =
    partners.find((p) => p.id === selectedPartnerId) || partners[0] || PARTNER_PHARMACIES[0];

  const totals = useMemo(
    () => computeCartTotals({ items: cartItems, partner: selectedPartner, isRecurring }),
    [cartItems, isRecurring, selectedPartner]
  );

  const requiresRx = cartItems.some((i) => i.rxRequired !== false);
  const hasRxProof = Boolean(rxRecordId || rxAttachmentUri || pharmacistCallback);

  const prescriptionDocs = useMemo(
    () =>
      (documents || []).filter((d) => {
        if (!d) return false;
        const text = `${d.category || ''} ${d.title || ''}`;
        if (/(invoice|billing|lab report)/i.test(text)) return false;
        return /(prescription|rx|discharge|summary)/i.test(text);
      }),
    [documents]
  );

  const catalogMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const userMeds = (medicines || [])
      .filter((m) => m && m.status === 'Active')
      .map((m) => {
        const est = estimateMedicinePricing(m.name);
        return {
          key: `med_${m.id}`,
          medicineId: m.id,
          medicineName: m.name,
          dosage: m.dosage || '',
          unitPriceInr: est.unitPriceInr,
          unitsPerPack: est.unitsPerPack,
          rxRequired: est.rxRequired,
          category: 'My Medicine',
        };
      });
    const combined = [...userMeds, ...QUICK_ADD_MEDICINES.map((c) => ({ ...c, key: c.id }))];
    if (!q) return QUICK_ADD_MEDICINES.slice(0, 6).map((c) => ({ ...c, key: c.id }));
    return combined.filter(
      (item) =>
        item.medicineName.toLowerCase().includes(q) ||
        String(item.dosage || '').toLowerCase().includes(q) ||
        String(item.category || '').toLowerCase().includes(q)
    );
  }, [medicines, searchQuery]);

  const activeOrders = useMemo(
    () => (pharmacyOrders || []).filter(isActiveOrder),
    [pharmacyOrders]
  );
  const historyOrders = useMemo(
    () => (pharmacyOrders || []).filter((o) => !isActiveOrder(o)),
    [pharmacyOrders]
  );

  // Bounded foreground polling on Active Orders tab in REMOTE mode.
  useEffect(() => {
    if (!remoteMode || activeTab !== 'active' || activeOrders.length === 0) return undefined;
    let cancelled = false;
    let timer = null;
    let attempts = 0;
    const scheduleNext = (delayMs) => {
      if (cancelled || attempts >= 6) return;
      timer = setTimeout(async () => {
        attempts += 1;
        try {
          await refreshPharmacyOrders();
          if (!cancelled) {
            setLastRefreshedAt(new Date().toISOString());
            setPartnerLoadError(null);
          }
          scheduleNext(Math.min(120000, 30000 * attempts));
        } catch (err) {
          if (cancelled) return;
          setPartnerLoadError(err?.message || translate(lang, 'workflow.offlineBanner'));
          if (err?.statusCode !== 401 && err?.statusCode !== 403) {
            scheduleNext(Math.min(120000, 30000 * (attempts + 1)));
          }
        }
      }, delayMs);
    };
    scheduleNext(30000);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [activeOrders.length, activeTab, lang, refreshPharmacyOrders, remoteMode]);

  const handleOpenConfirmReceipt = (order, line, item, suggestedUnits) => {
    setReceiptTarget({ order, line, item });
    setReceiptUnitsText(String(suggestedUnits ?? 0));
  };

  const handleSubmitConfirmReceipt = async () => {
    if (!receiptTarget) return;
    const parsed = Number.parseInt(receiptUnitsText, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      showToast({ type: 'warning', title: 'Invalid quantity', message: 'Enter a valid non-negative unit count.' });
      return;
    }
    setSubmittingReceipt(true);
    try {
      await pharmacyService.confirmReceipt(receiptTarget.order.id, {
        lineId: receiptTarget.line.id,
        receivedUnits: parsed,
        note: `Patient confirmed ${parsed} unit(s).`,
      });
      setReceiptTarget(null);
      await refreshAll();
      showToast({
        type: 'success',
        title: 'Receipt confirmation recorded',
        message: 'Balance update queued. Medication schedules stay unchanged.',
      });
    } catch (err) {
      showToast({ type: 'danger', title: 'Could not confirm receipt', message: err?.message || 'Try again.' });
    } finally {
      setSubmittingReceipt(false);
    }
  };

  const handlePickRxPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast({ type: 'warning', title: 'Permission needed', message: 'Allow photo access to attach a prescription.' });
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        setRxAttachmentUri(res.assets[0].uri);
        setRxAttachmentName(res.assets[0].fileName || 'Prescription photo');
        setRxRecordId(null);
        setPharmacistCallback(false);
        showToast({ type: 'success', title: 'Prescription photo attached', message: 'Ready for pharmacist verification.' });
      }
    } catch {
      showToast({ type: 'warning', title: 'Could not open photos', message: 'You can pick a saved record or request a callback.' });
    }
  };

  const handlePickRxPdf = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        setRxAttachmentUri(res.assets[0].uri);
        setRxAttachmentName(res.assets[0].name || 'Prescription file');
        setRxRecordId(null);
        setPharmacistCallback(false);
        showToast({ type: 'success', title: 'Prescription attached', message: res.assets[0].name || 'Document ready.' });
      }
    } catch {
      showToast({ type: 'warning', title: 'File picker unavailable', message: 'Pick from saved Health Records or request a callback.' });
    }
  };

  const handlePlaceOrder = async () => {
    if (cartItems.length === 0) {
      showToast({ type: 'warning', title: 'Empty cart', message: 'Add at least one medicine first.' });
      return;
    }
    if (!deliveryAddress.trim() || deliveryAddress.trim().length < 5) {
      showToast({ type: 'warning', title: 'Address required', message: 'Enter a valid delivery address.' });
      return;
    }
    if (requiresRx && !hasRxProof) {
      showToast({
        type: 'warning',
        title: 'Prescription verification required',
        message: 'Attach a prescription or enable Pharmacist Callback.',
      });
      return;
    }
    setPlacingOrder(true);
    try {
      const created = await pharmacyService.createOrder({
        patientScope: currentRecipient.patientScope,
        familyMemberId: currentRecipient.familyMemberId,
        recipientName: currentRecipient.name,
        deliveryCity: deliveryCity.trim() || 'Hyderabad',
        deliveryAddress: deliveryAddress.trim(),
        recipientPhone: recipientPhone.trim() || '+91 98480 00101',
        pharmacyId: selectedPartner.id,
        prescriptionRecordId: rxRecordId,
        prescriptionAttachmentUri: rxAttachmentUri,
        pharmacistCallbackRequested: pharmacistCallback,
        paymentMethod,
        isRecurring,
        recurringIntervalDays: isRecurring ? 30 : null,
        items: cartItems.map((it) => ({
          medicineId: it.medicineId,
          medicineName: it.medicineName,
          dosage: it.dosage,
          rxRequired: it.rxRequired,
          packQuantity: it.packQuantity,
          unitsPerPack: it.unitsPerPack,
          unitPriceInr: estimateMedicinePricing(it.medicineName, selectedPartner.id).unitPriceInr,
        })),
      });
      setCartItems([]);
      setRxRecordId(null);
      setRxAttachmentUri(null);
      setRxAttachmentName('');
      setPharmacistCallback(false);
      await refreshPharmacyOrders();
      setActiveTab('active');
      showToast({
        type: 'success',
        title: `Order ${created.orderNumber} placed`,
        message: `${selectedPartner.name} is preparing your refill.`,
      });
    } catch (err) {
      showToast({ type: 'danger', title: 'Order failed', message: err.message || 'Please try again.' });
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleAdvanceStatus = async (order) => {
    setAdvancingId(order.id);
    try {
      const updated = await pharmacyService.advanceOrderStatus(order.id);
      await refreshAll();
      if (updated.status === 'delivered') {
        const restockInfo = updated.restockedMedicines?.[0];
        const detail = restockInfo
          ? `${restockInfo.medicineName} stock updated to ${restockInfo.pillsRemaining} pills & invoice saved to Records.`
          : 'Digital invoice saved to Health Records.';
        showToast({ type: 'success', title: 'Order delivered!', message: detail, durationMs: 4200 });
      } else {
        showToast({
          type: 'info',
          title: `Order ${order.orderNumber} updated`,
          message: `Status: ${updated.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
        });
      }
    } catch (err) {
      showToast({ type: 'danger', title: 'Could not update status', message: err.message || 'Try again.' });
    } finally {
      setAdvancingId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelOrderTarget) return;
    const target = cancelOrderTarget;
    setCancelOrderTarget(null);
    try {
      await pharmacyService.cancelOrder(target.id);
      await refreshPharmacyOrders();
      showToast({ type: 'info', title: 'Order cancelled', message: `${target.orderNumber} has been cancelled.` });
    } catch (err) {
      showToast({ type: 'danger', title: 'Cannot cancel order', message: err.message || 'Order already dispatched.' });
    }
  };

  const handleReorder = (order) => {
    const items = (order.items || []).map((it) => ({
      key: it.medicineId || `name_${it.medicineName.toLowerCase()}`,
      medicineId: it.medicineId || null,
      medicineName: it.medicineName,
      dosage: it.dosage || '',
      rxRequired: it.rxRequired !== false,
      packQuantity: it.packQuantity || 1,
      unitsPerPack: it.unitsPerPack || 15,
      unitPriceInr: it.unitPriceInr,
    }));
    setCartItems(items);
    setActiveTab('refills');
    showToast({ type: 'info', title: 'Items loaded into cart', message: `Review prescription & checkout ${order.orderNumber}.` });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Connected Pharmacy"
        subtitle="Verified refills, comparison & live tracking"
        onBack={() => navigation.goBack()}
        rightAction={
          cartItems.length > 0 && activeTab !== 'refills' ? (
            <TouchableOpacity
              onPress={() => setActiveTab('refills')}
              style={styles.cartHeaderChip}
              accessibilityRole="button"
            >
              <ShoppingBag size={14} color={COLORS.textInverse} />
              <Text style={styles.cartHeaderText}>{cartItems.length}</Text>
            </TouchableOpacity>
          ) : null
        }
      />

      {/* Segmented Tabs */}
      <View style={styles.tabWrap}>
        <View style={[styles.segmentBar, depthEnabled && LAYER_STYLES.cardSubtle]}>
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            const badge = tab.key === 'active' && activeOrders.length > 0 ? activeOrders.length : 0;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text
                  style={[styles.segmentText, active && styles.segmentTextActive]}
                  numberOfLines={1}
                >
                  {tab.label}
                  {badge > 0 ? ` (${badge})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.inner}>
          {/* Clinical Dispensing Safety Banner */}
          <View style={styles.safetyStrip}>
            <ShieldCheck size={16} color={COLORS.primary} />
            <Text style={styles.safetyText}>
              Prescription medicines are verified and dispensed by licensed partner pharmacies.
            </Text>
          </View>

          {activeTab === 'refills' ? (
            <>
              {/* Recipient Switcher */}
              <Text style={styles.sectionLabel}>Ordering For</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recipientRow}
              >
                {recipients.map((rec) => {
                  const selected = rec.key === currentRecipient.key;
                  return (
                    <TouchableOpacity
                      key={rec.key}
                      onPress={() => handleSelectRecipient(rec)}
                      style={[styles.recipientChip, selected && styles.recipientChipActive]}
                    >
                      <Text
                        style={[
                          styles.recipientChipText,
                          selected && styles.recipientChipTextActive,
                        ]}
                      >
                        {rec.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Editable Delivery Details (supports parents in another city) */}
              <View style={[styles.card, depthEnabled && LAYER_STYLES.cardSubtle]}>
                <Text style={styles.cardHeading}>Delivery Details · {currentRecipient.name}</Text>
                <View style={styles.fieldRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={deliveryCity}
                    onChangeText={setDeliveryCity}
                    placeholder="City (e.g., Hyderabad)"
                    placeholderTextColor={COLORS.textMuted}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={recipientPhone}
                    onChangeText={setRecipientPhone}
                    placeholder="Phone number"
                    keyboardType="phone-pad"
                    placeholderTextColor={COLORS.textMuted}
                  />
                </View>
                <TextInput
                  style={[styles.input, { marginTop: 8 }]}
                  value={deliveryAddress}
                  onChangeText={setDeliveryAddress}
                  placeholder="Flat / Street / Landmark"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>

              {/* Smart Refill Alert Deck */}
              {suggestionsData.items?.length > 0 ? (
                <View style={styles.section}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionLabel}>
                      Low-Stock Refill Alerts ({suggestionsData.items.length})
                    </Text>
                    <TouchableOpacity onPress={handleAddAllLowStock} style={styles.refillAllBtn}>
                      <Text style={styles.refillAllText}>Refill All Low Stock</Text>
                    </TouchableOpacity>
                  </View>
                  {suggestionsData.items.map((item) => (
                    <RefillSuggestionCard
                      key={`${item.patientScope}_${item.medicineId}`}
                      item={item}
                      inCart={cartItems.some((c) => c.medicineId === item.medicineId)}
                      onAdd={() => addItemToCart(item)}
                    />
                  ))}
                </View>
              ) : null}

              {/* Medicine Search & Quick Add */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Search & Quick Add</Text>
                <View style={styles.searchWrap}>
                  <Search size={16} color={COLORS.textMuted} />
                  <TextInput
                    style={styles.searchInput}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Search Metformin, Telmisartan, Dolo 650, ORS..."
                    placeholderTextColor={COLORS.textMuted}
                  />
                </View>
                <View style={[styles.quickGrid, isWide && styles.quickGridWide]}>
                  {catalogMatches.map((entry) => (
                    <TouchableOpacity
                      key={entry.key}
                      onPress={() => addItemToCart(entry)}
                      style={[
                        styles.quickChip,
                        isWide && styles.quickChipHalf,
                        depthEnabled && LAYER_STYLES.cardSubtle,
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.quickName} numberOfLines={1}>
                          {entry.medicineName}
                        </Text>
                        <Text style={styles.quickSub} numberOfLines={1}>
                          {entry.dosage} · {formatInr(entry.unitPriceInr)}
                        </Text>
                      </View>
                      <View style={styles.quickPlus}>
                        <Plus size={14} color={COLORS.primary} />
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Refill Cart */}
              {cartItems.length > 0 ? (
                <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
                  <View style={styles.cardTitleRow}>
                    <ShoppingBag size={16} color={COLORS.textPrimary} />
                    <Text style={styles.cardHeading}>
                      Refill Cart ({cartItems.length})
                    </Text>
                  </View>

                  {cartItems.map((item) => {
                    const price = estimateMedicinePricing(
                      item.medicineName,
                      selectedPartner.id
                    ).unitPriceInr;
                    return (
                      <View key={item.key} style={styles.cartRow}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.cartName} numberOfLines={1}>
                            {item.medicineName}
                          </Text>
                          <Text style={styles.cartSub}>
                            {item.dosage || 'Pack'} · {item.unitsPerPack} units/pack ·{' '}
                            {item.rxRequired ? 'Rx' : 'OTC'}
                          </Text>
                        </View>
                        <View style={styles.stepper}>
                          <TouchableOpacity
                            onPress={() => updatePackQty(item.key, -1)}
                            style={styles.stepBtn}
                          >
                            <Minus size={13} color={COLORS.textPrimary} />
                          </TouchableOpacity>
                          <Text style={styles.stepVal}>{item.packQuantity}</Text>
                          <TouchableOpacity
                            onPress={() => updatePackQty(item.key, 1)}
                            style={styles.stepBtn}
                          >
                            <Plus size={13} color={COLORS.textPrimary} />
                          </TouchableOpacity>
                        </View>
                        <Text style={styles.cartLinePrice}>
                          {formatInr(price * item.packQuantity)}
                        </Text>
                        <TouchableOpacity
                          onPress={() => removeFromCart(item.key)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Trash2 size={15} color={COLORS.textMuted} />
                        </TouchableOpacity>
                      </View>
                    );
                  })}

                  <View style={styles.recurringRow}>
                    <RefreshCw size={15} color={COLORS.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recurringTitle}>Auto-Refill Every 30 Days</Text>
                      <Text style={styles.recurringSub}>Save 5% on monthly maintenance refills</Text>
                    </View>
                    <Switch
                      value={isRecurring}
                      onValueChange={setIsRecurring}
                      trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                      thumbColor={COLORS.primary}
                    />
                  </View>
                </View>
              ) : null}

              {/* Prescription Verification Card */}
              <View style={[styles.card, depthEnabled && LAYER_STYLES.cardSubtle]}>
                <View style={styles.cardTitleRow}>
                  <FileText size={16} color={requiresRx && !hasRxProof ? COLORS.warningText : COLORS.primary} />
                  <Text style={styles.cardHeading}>Prescription Verification</Text>
                  {requiresRx ? (
                    <View
                      style={[
                        styles.rxBadge,
                        { backgroundColor: hasRxProof ? COLORS.primaryLight : COLORS.warningBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.rxBadgeText,
                          { color: hasRxProof ? COLORS.primary : COLORS.warningText },
                        ]}
                      >
                        {hasRxProof ? 'Ready' : 'Required'}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.rxBtnRow}>
                  <TouchableOpacity
                    onPress={() => setShowRxPicker(true)}
                    style={styles.rxActionBtn}
                  >
                    <FileText size={14} color={COLORS.primary} />
                    <Text style={styles.rxActionText}>Health Records</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handlePickRxPhoto} style={styles.rxActionBtn}>
                    <Upload size={14} color={COLORS.primary} />
                    <Text style={styles.rxActionText}>Photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handlePickRxPdf} style={styles.rxActionBtn}>
                    <Package size={14} color={COLORS.primary} />
                    <Text style={styles.rxActionText}>PDF</Text>
                  </TouchableOpacity>
                </View>

                {rxRecordId || rxAttachmentUri ? (
                  <View style={styles.attachedRow}>
                    <Check size={14} color={COLORS.primary} />
                    <Text style={styles.attachedText} numberOfLines={1}>
                      {rxAttachmentName || 'Prescription attached from Health Records'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        setRxRecordId(null);
                        setRxAttachmentUri(null);
                        setRxAttachmentName('');
                      }}
                    >
                      <X size={14} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  </View>
                ) : null}

                <View style={styles.callbackRow}>
                  <PhoneCall size={15} color={COLORS.textPrimary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recurringTitle}>Request Licensed Pharmacist Callback</Text>
                    <Text style={styles.recurringSub}>
                      Verify prescription by phone before dispatch
                    </Text>
                  </View>
                  <Switch
                    value={pharmacistCallback}
                    onValueChange={(val) => {
                      setPharmacistCallback(val);
                      if (val) {
                        setRxRecordId(null);
                        setRxAttachmentUri(null);
                        setRxAttachmentName('');
                      }
                    }}
                    trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                    thumbColor={COLORS.primary}
                  />
                </View>
              </View>

              {/* Nearby Partner Comparison */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>
                  Compare Licensed Pharmacies ({partners.length})
                </Text>
                {partners.map((partner) => {
                  const pTotals =
                    cartItems.length > 0
                      ? computeCartTotals({ items: cartItems, partner, isRecurring })
                      : null;
                  return (
                    <PharmacyPartnerCard
                      key={partner.id}
                      partner={partner}
                      selected={partner.id === selectedPartner.id}
                      cartTotalInr={pTotals ? pTotals.totalInr : null}
                      deliveryFeeInr={pTotals ? pTotals.deliveryFeeInr : null}
                      onSelect={() => setSelectedPartnerId(partner.id)}
                    />
                  );
                })}
              </View>

              {/* Checkout Summary */}
              {cartItems.length > 0 ? (
                <View style={[styles.card, styles.checkoutCard]}>
                  <Text style={styles.cardHeading}>Payment Method</Text>
                  <View style={styles.payRow}>
                    {PAYMENT_METHODS.map((pm) => {
                      const active = paymentMethod === pm.key;
                      return (
                        <TouchableOpacity
                          key={pm.key}
                          onPress={() => setPaymentMethod(pm.key)}
                          style={[styles.payChip, active && styles.payChipActive]}
                        >
                          <Text style={[styles.payText, active && styles.payTextActive]}>
                            {pm.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={styles.billBox}>
                    <View style={styles.billRow}>
                      <Text style={styles.billLabel}>Subtotal</Text>
                      <Text style={styles.billVal}>{formatInr(totals.subtotalInr)}</Text>
                    </View>
                    <View style={styles.billRow}>
                      <Text style={styles.billLabel}>
                        Delivery (Free ≥ {formatInr(FREE_DELIVERY_THRESHOLD_INR)})
                      </Text>
                      <Text style={styles.billVal}>
                        {totals.deliveryFeeInr === 0 ? 'Free' : formatInr(totals.deliveryFeeInr)}
                      </Text>
                    </View>
                    {totals.discountInr > 0 ? (
                      <View style={styles.billRow}>
                        <Text style={[styles.billLabel, { color: COLORS.primary }]}>
                          Auto-Refill Savings (5%)
                        </Text>
                        <Text style={[styles.billVal, { color: COLORS.primary }]}>
                          −{formatInr(totals.discountInr)}
                        </Text>
                      </View>
                    ) : null}
                    <View style={[styles.billRow, styles.billTotalRow]}>
                      <Text style={styles.billTotalLabel}>Total Payable</Text>
                      <Text style={styles.billTotalVal}>{formatInr(totals.totalInr)}</Text>
                    </View>
                  </View>

                  {requiresRx && !hasRxProof ? (
                    <View style={styles.rxWarnRow}>
                      <AlertTriangle size={14} color={COLORS.warningText} />
                      <Text style={styles.rxWarnText}>
                        Attach a prescription or enable Pharmacist Callback to place order.
                      </Text>
                    </View>
                  ) : null}

                  <PrimaryButton
                    title={
                      placingOrder
                        ? 'Placing Order...'
                        : `Place Refill Order · ${formatInr(totals.totalInr)}`
                    }
                    onPress={handlePlaceOrder}
                    disabled={placingOrder}
                    icon={placingOrder ? <ActivityIndicator size="small" color={COLORS.textInverse} /> : null}
                  />
                </View>
              ) : null}
            </>
          ) : null}

          {activeTab === 'active' ? (
            activeOrders.length === 0 ? (
              <EmptyState
                icon={<Package size={26} color={COLORS.primary} />}
                title="No active deliveries"
                message="Place a refill order from Refills & Order to track pharmacist verification and courier arrival live."
                actionTitle="Order a Refill"
                onAction={() => setActiveTab('refills')}
              />
            ) : (
              <>
              <View style={styles.refreshRow}>
                <Text style={styles.refreshMeta}>
                  {remoteMode
                    ? `${translate(lang, 'workflow.lastUpdated')}: ${lastRefreshedAt ? new Date(lastRefreshedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Live load'}`
                    : translate(lang, 'workflow.simulationOnly')}
                </Text>
                <TouchableOpacity
                  onPress={async () => {
                    try {
                      await refreshPharmacyOrders();
                      setLastRefreshedAt(new Date().toISOString());
                      setPartnerLoadError(null);
                    } catch (err) {
                      setPartnerLoadError(err?.message || translate(lang, 'workflow.offlineBanner'));
                    }
                  }}
                  style={styles.refreshBtn}
                >
                  <Text style={styles.refreshBtnText}>{translate(lang, 'workflow.refresh')}</Text>
                </TouchableOpacity>
              </View>
              {partnerLoadError ? (
                <View style={styles.rxWarnRow}>
                  <AlertTriangle size={14} color={COLORS.warningText} />
                  <Text style={styles.rxWarnText}>{partnerLoadError}</Text>
                </View>
              ) : null}
              <FocusBanner navigation={navigation} id={focusId} rows={activeOrders}/>
              {focusedRows(activeOrders,focusId).map((order) => (
                <OrderTimelineTracker
                  key={order.id}
                  order={order}
                  showDemoAdvance={!remoteMode}
                  advancing={advancingId === order.id}
                  onAdvanceStatus={() => handleAdvanceStatus(order)}
                  onCancelOrder={() => setCancelOrderTarget(order)}
                  onViewInvoice={() => setInvoiceOrder(order)}
                  onConfirmReceipt={remoteMode ? handleOpenConfirmReceipt : undefined}
                />
              ))}
              </>
            )
          ) : null}

          {activeTab === 'history' ? (
            historyOrders.length === 0 ? (
              <EmptyState
                icon={<RefreshCw size={26} color={COLORS.primary} />}
                title="No past pharmacy orders"
                message="Delivered orders, invoices, and monthly recurring refills will appear here."
              />
            ) : (
              <>
              <FocusBanner navigation={navigation} id={focusId} rows={historyOrders}/>
              {focusedRows(historyOrders,focusId).map((order) => (
                <View key={order.id} style={[styles.card, depthEnabled && LAYER_STYLES.cardSubtle]}>
                  <View style={styles.histTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.histNum}>{order.orderNumber}</Text>
                      <Text style={styles.histSub}>
                        {order.pharmacyName} · For {order.recipientName}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.histBadge,
                        {
                          backgroundColor:
                            order.status === 'delivered' ? COLORS.primaryLight : COLORS.dangerBg,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.histBadgeText,
                          {
                            color:
                              order.status === 'delivered' ? COLORS.primary : COLORS.danger,
                          },
                        ]}
                      >
                        {order.status === 'delivered' ? 'Delivered' : 'Cancelled'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.histItems} numberOfLines={2}>
                    {(order.items || []).map((i) => `${i.medicineName} ×${i.packQuantity}`).join(', ')}
                  </Text>
                  <View style={styles.histFoot}>
                    <Text style={styles.histTotal}>
                      {formatInr(order.totalInr)}
                      {order.isRecurring ? ' · Monthly Auto-Refill' : ''}
                    </Text>
                    <View style={styles.histActions}>
                      <TouchableOpacity
                        onPress={() => setInvoiceOrder(order)}
                        style={styles.histBtn}
                      >
                        <Text style={styles.histBtnText}>Invoice</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleReorder(order)}
                        style={[styles.histBtn, { backgroundColor: COLORS.primaryFill }]}
                      >
                        <Text style={[styles.histBtnText, { color: COLORS.textInverse }]}>
                          Reorder
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))}
              </>
            )
          ) : null}
        </View>
      </ScrollView>

      {/* Pick Saved Prescription Modal */}
      <Modal
        visible={showRxPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowRxPicker(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Saved Prescription</Text>
              <TouchableOpacity onPress={() => setShowRxPicker(false)}>
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {(prescriptionDocs.length > 0 ? prescriptionDocs : documents || []).map((doc) => (
                <TouchableOpacity
                  key={doc.id}
                  onPress={() => {
                    setRxRecordId(doc.id);
                    setRxAttachmentName(doc.title || doc.fileName || 'Health Record');
                    setRxAttachmentUri(null);
                    setPharmacistCallback(false);
                    setShowRxPicker(false);
                    showToast({ type: 'success', title: 'Record attached', message: doc.title });
                  }}
                  style={styles.docRow}
                >
                  <FileText size={16} color={COLORS.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.docTitle} numberOfLines={1}>
                      {doc.title}
                    </Text>
                    <Text style={styles.docSub}>{doc.category || 'Health Record'}</Text>
                  </View>
                </TouchableOpacity>
              ))}
              {(!documents || documents.length === 0) ? (
                <Text style={styles.docEmpty}>No saved Health Records yet. Upload a photo or request a pharmacist callback.</Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Digital Invoice Modal */}
      <Modal
        visible={Boolean(invoiceOrder)}
        transparent
        animationType="fade"
        onRequestClose={() => setInvoiceOrder(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Digital Pharmacy Invoice</Text>
              <TouchableOpacity onPress={() => setInvoiceOrder(null)}>
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            {invoiceOrder ? (
              <ScrollView>
                <Text style={styles.invNum}>{invoiceOrder.orderNumber}</Text>
                <Text style={styles.invMeta}>{invoiceOrder.pharmacyName}</Text>
                <Text style={styles.invMeta}>
                  License: {invoiceOrder.pharmacyLicense || 'Verified Partner'}
                </Text>
                <Text style={[styles.invMeta, { marginTop: 6 }]}>
                  Patient / Recipient: {invoiceOrder.recipientName}
                </Text>
                <Text style={styles.invMeta}>{invoiceOrder.deliveryAddress}</Text>
                <View style={styles.invDivider} />
                {(invoiceOrder.items || []).map((item) => (
                  <View key={item.id} style={styles.billRow}>
                    <Text style={styles.billLabel}>
                      {item.medicineName} × {item.packQuantity}
                    </Text>
                    <Text style={styles.billVal}>{formatInr(item.lineTotalInr)}</Text>
                  </View>
                ))}
                <View style={styles.invDivider} />
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>Subtotal</Text>
                  <Text style={styles.billVal}>{formatInr(invoiceOrder.subtotalInr)}</Text>
                </View>
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>Delivery Fee</Text>
                  <Text style={styles.billVal}>{formatInr(invoiceOrder.deliveryFeeInr)}</Text>
                </View>
                {invoiceOrder.discountInr > 0 ? (
                  <View style={styles.billRow}>
                    <Text style={[styles.billLabel, { color: COLORS.primary }]}>Discount</Text>
                    <Text style={[styles.billVal, { color: COLORS.primary }]}>
                      −{formatInr(invoiceOrder.discountInr)}
                    </Text>
                  </View>
                ) : null}
                <View style={[styles.billRow, styles.billTotalRow]}>
                  <Text style={styles.billTotalLabel}>Total ({String(invoiceOrder.paymentMethod).toUpperCase()})</Text>
                  <Text style={styles.billTotalVal}>{formatInr(invoiceOrder.totalInr)}</Text>
                </View>
                {invoiceOrder.invoiceRecordId && (!remoteMode || invoiceOrder.invoiceAvailable) ? (
                  <Text style={styles.invSavedNote}>
                    Saved automatically in Health Records → Billing & Invoice.
                  </Text>
                ) : remoteMode ? (
                  <Text style={styles.invSavedNote}>
                    {translate(lang, 'workflow.invoiceUnavailable')}
                  </Text>
                ) : null}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Confirm Received Units Modal */}
      <Modal
        visible={Boolean(receiptTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setReceiptTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{translate(lang, 'workflow.confirmReceipt')}</Text>
              <TouchableOpacity onPress={() => setReceiptTarget(null)}>
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.invMeta}>
              {receiptTarget?.item?.medicineName || 'Medicine'} ({receiptTarget?.order?.orderNumber})
            </Text>
            <Text style={[styles.invMeta, { marginTop: 4, marginBottom: 8 }]}>
              {translate(lang, 'workflow.scheduleUnchanged')}
            </Text>
            <TextInput
              style={styles.input}
              value={receiptUnitsText}
              onChangeText={setReceiptUnitsText}
              keyboardType="number-pad"
              placeholder="Units received"
              placeholderTextColor={COLORS.textMuted}
            />
            <View style={{ marginTop: 12 }}>
              <PrimaryButton
                title={submittingReceipt ? 'Submitting...' : translate(lang, 'workflow.confirmReceipt')}
                disabled={submittingReceipt}
                onPress={handleSubmitConfirmReceipt}
              />
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmationDialog
        visible={Boolean(cancelOrderTarget)}
        title="Cancel Pharmacy Order?"
        message={`Cancel order ${cancelOrderTarget?.orderNumber || ''}? You can reorder anytime from Past & Recurring.`}
        confirmLabel="Cancel Order"
        cancelLabel="Keep Order"
        destructive
        onCancel={() => setCancelOrderTarget(null)}
        onConfirm={handleConfirmCancel}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1, backgroundColor: COLORS.background },
    content: { padding: SPACING.lg, paddingBottom: SPACING.xxxl },
    inner: { width: '100%', maxWidth: 780, alignSelf: 'center' },
    tabWrap: {
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.xs,
      backgroundColor: COLORS.background,
    },
    segmentBar: {
      flexDirection: 'row',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 9,
      paddingHorizontal: 6,
      borderRadius: RADIUS.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentBtnActive: {
      backgroundColor: COLORS.primaryFill,
    },
    segmentText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.textSecondary,
    },
    segmentTextActive: {
      color: COLORS.textInverse,
    },
    cartHeaderChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.primaryFill,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
    },
    cartHeaderText: {
      fontSize: 12,
      fontWeight: '800',
      color: COLORS.textInverse,
      fontVariant: ['tabular-nums'],
    },
    safetyStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.md,
      padding: 10,
      marginBottom: SPACING.md,
    },
    safetyText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.primary,
      lineHeight: 17,
    },
    section: { marginTop: SPACING.md },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      color: COLORS.textSecondary,
      marginBottom: 8,
    },
    refillAllBtn: {
      backgroundColor: COLORS.navySoft,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
      marginBottom: 8,
    },
    refillAllText: { fontSize: 11.5, fontWeight: '700', color: COLORS.infoText },
    recipientRow: { gap: 8, paddingBottom: SPACING.sm },
    recipientChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    recipientChipActive: {
      backgroundColor: COLORS.navyPrimary,
      borderColor: COLORS.navyPrimary,
    },
    recipientChipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textSecondary },
    recipientChipTextActive: { color: COLORS.textOnDark },
    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      marginTop: SPACING.sm,
    },
    checkoutCard: { marginTop: SPACING.lg, gap: 12 },
    cardTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginBottom: 8,
    },
    cardHeading: {
      flex: 1,
      fontSize: 14.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    fieldRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
    input: {
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 11,
      paddingVertical: 9,
      fontSize: 13.5,
      color: COLORS.textPrimary,
    },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.md,
      paddingHorizontal: 12,
      paddingVertical: 9,
      marginBottom: 10,
    },
    searchInput: { flex: 1, fontSize: 13.5, color: COLORS.textPrimary },
    quickGrid: { gap: 8 },
    quickGridWide: { flexDirection: 'row', flexWrap: 'wrap' },
    quickChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      borderRadius: RADIUS.md,
      padding: 11,
    },
    quickChipHalf: {
      flexBasis: '48%',
      flexGrow: 1,
      minWidth: 240,
    },
    quickName: { fontSize: 13.5, fontWeight: '700', color: COLORS.textPrimary },
    quickSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 1, fontVariant: ['tabular-nums'] },
    quickPlus: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cartRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 9,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
    },
    cartName: { fontSize: 13.5, fontWeight: '700', color: COLORS.textPrimary },
    cartSub: { fontSize: 11.5, color: COLORS.textSecondary, marginTop: 1 },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.full,
      borderWidth: 1,
      borderColor: COLORS.border,
      paddingHorizontal: 4,
      paddingVertical: 2,
      gap: 6,
    },
    stepBtn: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
    stepVal: { fontSize: 12.5, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    cartLinePrice: {
      minWidth: 54,
      textAlign: 'right',
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    recurringRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      marginTop: 8,
      paddingTop: 10,
    },
    recurringTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
    recurringSub: { fontSize: 11.5, color: COLORS.textSecondary },
    rxBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full },
    rxBadgeText: { fontSize: 10.5, fontWeight: '700' },
    rxBtnRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    rxActionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.sm,
      paddingVertical: 9,
    },
    rxActionText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    attachedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.sm,
      padding: 8,
      marginTop: 8,
    },
    attachedText: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.primary },
    callbackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
    },
    payRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    payChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    payChipActive: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
    payText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
    payTextActive: { color: COLORS.primary },
    billBox: {
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.md,
      padding: 12,
      gap: 6,
    },
    billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    billLabel: { fontSize: 12.5, color: COLORS.textSecondary },
    billVal: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    billTotalRow: {
      borderTopWidth: 1,
      borderTopColor: COLORS.border,
      paddingTop: 7,
      marginTop: 4,
    },
    billTotalLabel: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
    billTotalVal: { fontSize: 16.5, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    rxWarnRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.warningBg,
      borderRadius: RADIUS.sm,
      padding: 9,
    },
    rxWarnText: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.warningText },
    histTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    histNum: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    histSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
    histBadge: { paddingHorizontal: 9, paddingVertical: 3.5, borderRadius: RADIUS.full },
    histBadgeText: { fontSize: 11, fontWeight: '700' },
    histItems: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 8 },
    histFoot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 10,
      paddingTop: 9,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
    },
    histTotal: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    histActions: { flexDirection: 'row', gap: 8 },
    histBtn: {
      backgroundColor: COLORS.navySoft,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
    },
    histBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.infoText },
    modalBackdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavyStrong,
      justifyContent: 'flex-end',
      padding: SPACING.md,
    },
    modalSheet: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      maxHeight: '72%',
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.md,
    },
    modalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
    docRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.md,
      padding: 12,
    },
    docTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.textPrimary },
    docSub: { fontSize: 11.5, color: COLORS.textSecondary, marginTop: 1 },
    docEmpty: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 19 },
    invNum: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    invMeta: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
    invDivider: { height: 1, backgroundColor: COLORS.borderLight, marginVertical: 10 },
    invSavedNote: {
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.primary,
      marginTop: 10,
      textAlign: 'center',
    },
    refreshRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
      gap: 8,
    },
    refreshMeta: { fontSize: 11.5, color: COLORS.textMuted, flex: 1 },
    refreshBtn: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    refreshBtnText: { fontSize: 11.5, fontWeight: '700', color: COLORS.primary },
  })
);
